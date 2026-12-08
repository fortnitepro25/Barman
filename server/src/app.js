
const express = require("express");
const cors = require("cors");
const session = require("express-session");
const SQLiteStore = require("connect-sqlite3")(session);
const bcrypt = require("bcryptjs");
const path = require("node:path");
require("dotenv").config();

const prisma = require("./db");
const {
  isObject,
  normalizedEmail,
  optionalString,
  positiveId,
  trimmedString,
  validDate,
  validHttpUrl,
} = require("./validation");

const app = express();

const sessionSecret = process.env.SESSION_SECRET;

if (!sessionSecret || sessionSecret.length < 32) {
  throw new Error("SESSION_SECRET must be set to at least 32 characters.");
}

app.set("trust proxy", process.env.TRUST_PROXY === "true" ? 1 : false);

const allowedOrigins = (process.env.CLIENT_URL || "http://localhost:5173")
  .split(",")
  .map((origin) => origin.trim())
  .filter(Boolean);

app.use(cors({
  origin(origin, callback) {
    callback(null, !origin || allowedOrigins.includes(origin));
  },
  credentials: true,
}));

app.use(express.json({ limit: "1mb" }));

app.use((req, res, next) => {
  if (["POST", "PUT", "PATCH"].includes(req.method) && !isObject(req.body)) {
    return res.status(400).json({ error: "Request body must be a JSON object." });
  }

  next();
});

const sessionStore = new SQLiteStore({
  db: process.env.SESSION_DB || "sessions.db",
  dir: path.resolve(__dirname, ".."),
  concurrentDb: true,
});

app.use(session({
  name: "barman.sid",
  store: sessionStore,
  secret: sessionSecret,
  resave: false,
  saveUninitialized: false,
  cookie: {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    maxAge: 1000 * 60 * 60 * 24 * 7,
  },
}));

function requireAuth(req, res, next) {
  if (!req.session.userId || !req.session.barId) {
    return res.status(401).json({ error: "Please log in first." });
  }

  next();
}

function makeSlug(value) {
  return value
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}

function publicBar(bar) {
  return {
    id: bar.id,
    name: bar.name,
    slug: bar.slug,
    description: bar.description,
    address: bar.address,
    accentColor: bar.accentColor,
    backgroundColor: bar.backgroundColor,
    logoUrl: bar.logoUrl,
  };
}

function establishSession(req, user, bar) {
  return new Promise((resolve, reject) => {
    req.session.regenerate((regenerateError) => {
      if (regenerateError) {
        reject(regenerateError);
        return;
      }

      req.session.userId = user.id;
      req.session.barId = bar.id;
      req.session.save((saveError) => {
        if (saveError) {
          reject(saveError);
          return;
        }

        resolve();
      });
    });
  });
}

function handleError(res, error) {
  if (error.code === "P2002") {
    return res.status(409).json({ error: "That value is already in use." });
  }

  if (error.code === "P2025") {
    return res.status(404).json({ error: "Item not found." });
  }

  console.error(error);
  return res.status(500).json({ error: "Something went wrong on the server." });
}

// HEALTH

app.get("/api/health", (req, res) => {
  res.json({ status: "ok", application: "BARMAN" });
});

app.get("/api/health/database", async (req, res) => {
  try {
    await prisma.$queryRaw`SELECT 1`;
    res.json({ status: "ok", database: "connected" });
  } catch (error) {
    handleError(res, error);
  }
});

// AUTHENTICATION

app.post("/api/auth/register", async (req, res) => {
  try {
    const { name, email, password, barName, setupCode } = req.body;

    if (!process.env.SETUP_CODE) {
      return res.status(503).json({
        error: "Registration is disabled. Configure SETUP_CODE in server/.env first.",
      });
    }

    if (setupCode !== process.env.SETUP_CODE) {
      return res.status(403).json({ error: "Invalid setup code." });
    }

    const cleanName = trimmedString(name, 100);
    const cleanEmail = normalizedEmail(email);
    const cleanBarName = trimmedString(barName, 120);

    if (!cleanName || !cleanEmail || !cleanBarName) {
      return res.status(400).json({ error: "Please fill in every field." });
    }

    if (typeof password !== "string" || password.length < 8 || password.length > 128) {
      return res.status(400).json({
        error: "Password must contain between 8 and 128 characters.",
      });
    }

    const slug = makeSlug(cleanBarName);

    if (!slug) {
      return res.status(400).json({ error: "Please enter a valid bar name." });
    }

    const passwordHash = await bcrypt.hash(password, 12);

    const user = await prisma.user.create({
      data: {
        name: cleanName,
        email: cleanEmail,
        passwordHash,
        bar: {
          create: {
            name: cleanBarName,
            slug,
          },
        },
      },
      include: { bar: true },
    });

    await establishSession(req, user, user.bar);

    res.status(201).json({
      user: {
        id: user.id,
        name: user.name,
        email: user.email,
      },
      bar: publicBar(user.bar),
    });
  } catch (error) {
    handleError(res, error);
  }
});

app.post("/api/auth/login", async (req, res) => {
  try {
    const { email, password } = req.body;
    const cleanEmail = normalizedEmail(email);

    if (!cleanEmail || typeof password !== "string" || !password || password.length > 128) {
      return res.status(400).json({ error: "Email and password are required." });
    }

    const user = await prisma.user.findUnique({
      where: { email: cleanEmail },
      include: { bar: true },
    });

    if (!user || !user.bar) {
      return res.status(401).json({ error: "Invalid email or password." });
    }

    const passwordMatches = await bcrypt.compare(password, user.passwordHash);

    if (!passwordMatches) {
      return res.status(401).json({ error: "Invalid email or password." });
    }

    await establishSession(req, user, user.bar);

    res.json({
      user: {
        id: user.id,
        name: user.name,
        email: user.email,
      },
      bar: publicBar(user.bar),
    });
  } catch (error) {
    handleError(res, error);
  }
});

app.get("/api/auth/me", requireAuth, async (req, res) => {
  try {
    const user = await prisma.user.findUnique({
      where: { id: req.session.userId },
      include: { bar: true },
    });

    if (!user || !user.bar) {
      return req.session.destroy((error) => {
        if (error) {
          return res.status(500).json({ error: "Could not clear the invalid session." });
        }

        res.clearCookie("barman.sid", {
          httpOnly: true,
          sameSite: "lax",
          secure: process.env.NODE_ENV === "production",
        });
        return res.status(401).json({ error: "Session is no longer valid." });
      });
    }

    res.json({
      user: {
        id: user.id,
        name: user.name,
        email: user.email,
      },
      bar: publicBar(user.bar),
    });
  } catch (error) {
    handleError(res, error);
  }
});

app.post("/api/auth/logout", (req, res) => {
  req.session.destroy((error) => {
    if (error) {
      return res.status(500).json({ error: "Could not log out." });
    }

    res.clearCookie("barman.sid", {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
    });
    res.json({ message: "Logged out." });
  });
});

// PUBLIC BAR WEBSITE

app.get("/api/public/:slug", async (req, res) => {
  try {
    const bar = await prisma.bar.findUnique({
      where: { slug: req.params.slug },
      select: {
        name: true,
        slug: true,
        description: true,
        address: true,
        accentColor: true,
        backgroundColor: true,
        logoUrl: true,
        menuItems: {
          where: { available: true },
          orderBy: { category: "asc" },
        },
        events: {
          where: { published: true, startsAt: { gte: new Date() } },
          orderBy: { startsAt: "asc" },
        },
      },
    });

    if (!bar) {
      return res.status(404).json({ error: "Bar not found." });
    }

    res.json({ bar });
  } catch (error) {
    handleError(res, error);
  }
});

// PUBLIC RESERVATION FORM

app.post("/api/public/:slug/reservations", async (req, res) => {
  try {
    const { customerName, customerEmail, reservationAt, guestCount, notes } = req.body;
    const name = trimmedString(customerName, 100);
    const email = normalizedEmail(customerEmail);
    const date = validDate(reservationAt);
    const cleanNotes = optionalString(notes, 1000);

    if (!name || !email || !date || !Number.isInteger(guestCount) || cleanNotes === null) {
      return res.status(400).json({ error: "Please fill in all required fields." });
    }

    if (date.getTime() <= Date.now()) {
      return res.status(400).json({ error: "Reservation date must be in the future." });
    }

    if (guestCount < 1 || guestCount > 20) {
      return res.status(400).json({ error: "Guest count must be between 1 and 20." });
    }

    const bar = await prisma.bar.findUnique({
      where: { slug: req.params.slug },
    });

    if (!bar) {
      return res.status(404).json({ error: "Bar not found." });
    }

    const reservation = await prisma.reservation.create({
      data: {
        barId: bar.id,
        customerName: name,
        customerEmail: email,
        reservationAt: date,
        guestCount,
        notes: cleanNotes,
      },
    });

    res.status(201).json({
      message: "Reservation request received.",
      reservation,
    });
  } catch (error) {
    handleError(res, error);
  }
});

// MANAGEMENT: RESERVATIONS

app.get("/api/reservations", requireAuth, async (req, res) => {
  try {
    const reservations = await prisma.reservation.findMany({
      where: { barId: req.session.barId },
      orderBy: { reservationAt: "asc" },
    });

    res.json({ reservations });
  } catch (error) {
    handleError(res, error);
  }
});

app.post("/api/reservations", requireAuth, async (req, res) => {
  try {
    const { customerName, customerEmail, reservationAt, guestCount, notes } = req.body;
    const name = trimmedString(customerName, 100);
    const email = normalizedEmail(customerEmail);
    const date = validDate(reservationAt);
    const cleanNotes = optionalString(notes, 1000);

    if (!name || !email || !date || !Number.isInteger(guestCount) || cleanNotes === null) {
      return res.status(400).json({ error: "Please fill in all required fields." });
    }

    if (date.getTime() <= Date.now()) {
      return res.status(400).json({ error: "Reservation date must be in the future." });
    }

    if (guestCount < 1 || guestCount > 20) {
      return res.status(400).json({ error: "Guest count must be between 1 and 20." });
    }

    const reservation = await prisma.reservation.create({
      data: {
        barId: req.session.barId,
        customerName: name,
        customerEmail: email,
        reservationAt: date,
        guestCount,
        notes: cleanNotes,
      },
    });

    res.status(201).json({ reservation });
  } catch (error) {
    handleError(res, error);
  }
});

app.patch("/api/reservations/:id", requireAuth, async (req, res) => {
  try {
    const id = positiveId(req.params.id);
    const { status } = req.body;
    const allowed = ["PENDING", "CONFIRMED", "COMPLETED", "CANCELLED"];

    if (!id) {
      return res.status(400).json({ error: "Invalid reservation id." });
    }

    const existing = await prisma.reservation.findFirst({
      where: { id, barId: req.session.barId },
    });

    if (!existing) {
      return res.status(404).json({ error: "Reservation not found." });
    }

    if (!allowed.includes(status)) {
      return res.status(400).json({ error: "Invalid reservation status." });
    }

    const reservation = await prisma.reservation.update({
      where: { id },
      data: { status },
    });

    res.json({ reservation });
  } catch (error) {
    handleError(res, error);
  }
});

// MANAGEMENT: MENU

app.get("/api/menu", requireAuth, async (req, res) => {
  try {
    const menuItems = await prisma.menuItem.findMany({
      where: { barId: req.session.barId },
      orderBy: [{ category: "asc" }, { name: "asc" }],
    });

    res.json({ menuItems });
  } catch (error) {
    handleError(res, error);
  }
});

app.post("/api/menu", requireAuth, async (req, res) => {
  try {
    const { name, description, priceCents, category } = req.body;
    const cleanName = trimmedString(name, 100);
    const cleanDescription = optionalString(description, 1000);
    const cleanCategory = category === undefined
      ? "Drinks"
      : trimmedString(category, 60);

    if (
      !cleanName
      || cleanDescription === null
      || !cleanCategory
      || !Number.isSafeInteger(priceCents)
      || priceCents < 0
    ) {
      return res.status(400).json({ error: "Name and a valid price are required." });
    }

    const menuItem = await prisma.menuItem.create({
      data: {
        barId: req.session.barId,
        name: cleanName,
        description: cleanDescription,
        priceCents,
        category: cleanCategory,
      },
    });

    res.status(201).json({ menuItem });
  } catch (error) {
    handleError(res, error);
  }
});

app.patch("/api/menu/:id", requireAuth, async (req, res) => {
  try {
    const id = positiveId(req.params.id);
    if (!id) {
      return res.status(400).json({ error: "Invalid menu item id." });
    }

    const existing = await prisma.menuItem.findFirst({
      where: { id, barId: req.session.barId },
    });

    if (!existing) {
      return res.status(404).json({ error: "Menu item not found." });
    }

    const data = {};
    if (req.body.name !== undefined) {
      data.name = trimmedString(req.body.name, 100);
      if (!data.name) return res.status(400).json({ error: "Name cannot be empty." });
    }

    if (req.body.description !== undefined) {
      data.description = optionalString(req.body.description, 1000);
      if (data.description === null) {
        return res.status(400).json({ error: "Description is too long or invalid." });
      }
    }

    if (req.body.category !== undefined) {
      data.category = trimmedString(req.body.category, 60);
      if (!data.category) return res.status(400).json({ error: "Category cannot be empty." });
    }

    if (req.body.available !== undefined) {
      if (typeof req.body.available !== "boolean") {
        return res.status(400).json({ error: "Availability must be true or false." });
      }
      data.available = req.body.available;
    }

    if (req.body.priceCents !== undefined) {
      if (!Number.isSafeInteger(req.body.priceCents) || req.body.priceCents < 0) {
        return res.status(400).json({ error: "Invalid price." });
      }
      data.priceCents = req.body.priceCents;
    }

    if (Object.keys(data).length === 0) {
      return res.status(400).json({ error: "Provide at least one field to update." });
    }

    const menuItem = await prisma.menuItem.update({ where: { id }, data });
    res.json({ menuItem });
  } catch (error) {
    handleError(res, error);
  }
});

app.delete("/api/menu/:id", requireAuth, async (req, res) => {
  try {
    const id = positiveId(req.params.id);
    if (!id) {
      return res.status(400).json({ error: "Invalid menu item id." });
    }

    const existing = await prisma.menuItem.findFirst({
      where: { id, barId: req.session.barId },
    });

    if (!existing) {
      return res.status(404).json({ error: "Menu item not found." });
    }

    await prisma.menuItem.delete({ where: { id } });
    res.json({ message: "Menu item deleted." });
  } catch (error) {
    handleError(res, error);
  }
});

// MANAGEMENT: EVENTS

app.get("/api/events", requireAuth, async (req, res) => {
  try {
    const events = await prisma.event.findMany({
      where: { barId: req.session.barId },
      orderBy: { startsAt: "asc" },
    });

    res.json({ events });
  } catch (error) {
    handleError(res, error);
  }
});

app.post("/api/events", requireAuth, async (req, res) => {
  try {
    const { title, description, startsAt, imageUrl, published } = req.body;
    const cleanTitle = trimmedString(title, 150);
    const cleanDescription = optionalString(description, 2000);
    const date = validDate(startsAt);

    if (
      !cleanTitle
      || !date
      || cleanDescription === null
      || !validHttpUrl(imageUrl)
      || (published !== undefined && typeof published !== "boolean")
    ) {
      return res.status(400).json({ error: "Event title and valid date are required." });
    }

    const event = await prisma.event.create({
      data: {
        barId: req.session.barId,
        title: cleanTitle,
        description: cleanDescription,
        startsAt: date,
        imageUrl: imageUrl || null,
        published: published ?? false,
      },
    });

    res.status(201).json({ event });
  } catch (error) {
    handleError(res, error);
  }
});

app.patch("/api/events/:id", requireAuth, async (req, res) => {
  try {
    const id = positiveId(req.params.id);
    if (!id) {
      return res.status(400).json({ error: "Invalid event id." });
    }

    const existing = await prisma.event.findFirst({
      where: { id, barId: req.session.barId },
    });

    if (!existing) {
      return res.status(404).json({ error: "Event not found." });
    }

    const data = {};
    if (req.body.title !== undefined) {
      data.title = trimmedString(req.body.title, 150);
      if (!data.title) return res.status(400).json({ error: "Event title cannot be empty." });
    }

    if (req.body.description !== undefined) {
      data.description = optionalString(req.body.description, 2000);
      if (data.description === null) {
        return res.status(400).json({ error: "Description is too long or invalid." });
      }
    }

    if (req.body.imageUrl !== undefined) {
      if (!validHttpUrl(req.body.imageUrl)) {
        return res.status(400).json({ error: "Image URL must use HTTP or HTTPS." });
      }
      data.imageUrl = req.body.imageUrl || null;
    }

    if (req.body.published !== undefined) {
      if (typeof req.body.published !== "boolean") {
        return res.status(400).json({ error: "Published must be true or false." });
      }
      data.published = req.body.published;
    }

    if (req.body.startsAt !== undefined) {
      const date = validDate(req.body.startsAt);
      if (!date) {
        return res.status(400).json({ error: "Invalid event date." });
      }
      data.startsAt = date;
    }

    if (Object.keys(data).length === 0) {
      return res.status(400).json({ error: "Provide at least one field to update." });
    }

    const event = await prisma.event.update({ where: { id }, data });
    res.json({ event });
  } catch (error) {
    handleError(res, error);
  }
});

app.delete("/api/events/:id", requireAuth, async (req, res) => {
  try {
    const id = positiveId(req.params.id);
    if (!id) {
      return res.status(400).json({ error: "Invalid event id." });
    }

    const existing = await prisma.event.findFirst({
      where: { id, barId: req.session.barId },
    });

    if (!existing) {
      return res.status(404).json({ error: "Event not found." });
    }

    await prisma.event.delete({ where: { id } });
    res.json({ message: "Event deleted." });
  } catch (error) {
    handleError(res, error);
  }
});

// MANAGEMENT: BAR SETTINGS

app.get("/api/bar", requireAuth, async (req, res) => {
  try {
    const bar = await prisma.bar.findUnique({
      where: { id: req.session.barId },
    });

    if (!bar) {
      return res.status(404).json({ error: "Venue not found." });
    }

    res.json({ bar: publicBar(bar) });
  } catch (error) {
    handleError(res, error);
  }
});

app.patch("/api/bar", requireAuth, async (req, res) => {
  try {
    const data = {};

    if (req.body.name !== undefined) {
      data.name = trimmedString(req.body.name, 120);
      if (!data.name) return res.status(400).json({ error: "Bar name cannot be empty." });
    }

    if (req.body.slug !== undefined) {
      const requestedSlug = trimmedString(req.body.slug, 120);
      data.slug = requestedSlug ? makeSlug(requestedSlug) : "";
      if (!data.slug) return res.status(400).json({ error: "Please enter a valid venue slug." });
    }

    if (req.body.description !== undefined) {
      data.description = optionalString(req.body.description, 2000);
      if (data.description === null) {
        return res.status(400).json({ error: "Description is too long or invalid." });
      }
    }

    if (req.body.address !== undefined) {
      data.address = optionalString(req.body.address, 300);
      if (data.address === null) {
        return res.status(400).json({ error: "Address is too long or invalid." });
      }
    }

    for (const field of ["accentColor", "backgroundColor"]) {
      if (req.body[field] !== undefined) {
        if (typeof req.body[field] !== "string" || !/^#[0-9a-f]{6}$/i.test(req.body[field])) {
          return res.status(400).json({ error: `${field} must be a six-digit hex color.` });
        }
        data[field] = req.body[field].toLowerCase();
      }
    }

    if (req.body.logoUrl !== undefined) {
      if (!validHttpUrl(req.body.logoUrl)) {
        return res.status(400).json({ error: "Logo URL must use HTTP or HTTPS." });
      }
      data.logoUrl = req.body.logoUrl || null;
    }

    if (Object.keys(data).length === 0) {
      return res.status(400).json({ error: "Provide at least one field to update." });
    }

    const bar = await prisma.bar.update({
      where: { id: req.session.barId },
      data,
    });

    res.json({ bar: publicBar(bar) });
  } catch (error) {
    handleError(res, error);
  }
});

// MANAGEMENT: FLOOR PLAN

const tableStatuses = ["AVAILABLE", "RESERVED", "OCCUPIED"];

app.get("/api/floor-plan", requireAuth, async (req, res) => {
  try {
    const tables = await prisma.floorTable.findMany({
      where: { barId: req.session.barId },
      orderBy: { name: "asc" },
    });

    res.json({ tables });
  } catch (error) {
    handleError(res, error);
  }
});

app.post("/api/floor-plan", requireAuth, async (req, res) => {
  try {
    const { name, seats, status = "AVAILABLE" } = req.body;
    const cleanName = trimmedString(name, 30);

    if (
      !cleanName
      || !Number.isInteger(seats)
      || seats < 1
      || seats > 30
      || !tableStatuses.includes(status)
    ) {
      return res.status(400).json({ error: "Provide a table name, 1-30 seats, and a valid status." });
    }

    const table = await prisma.floorTable.create({
      data: {
        barId: req.session.barId,
        name: cleanName,
        seats,
        status,
      },
    });

    res.status(201).json({ table });
  } catch (error) {
    handleError(res, error);
  }
});

app.patch("/api/floor-plan/:id", requireAuth, async (req, res) => {
  try {
    const id = positiveId(req.params.id);
    if (!id) {
      return res.status(400).json({ error: "Invalid table id." });
    }

    const existing = await prisma.floorTable.findFirst({
      where: { id, barId: req.session.barId },
    });

    if (!existing) {
      return res.status(404).json({ error: "Table not found." });
    }

    const data = {};
    if (req.body.name !== undefined) {
      data.name = trimmedString(req.body.name, 30);
      if (!data.name) return res.status(400).json({ error: "Table name cannot be empty." });
    }

    if (req.body.seats !== undefined) {
      if (!Number.isInteger(req.body.seats) || req.body.seats < 1 || req.body.seats > 30) {
        return res.status(400).json({ error: "Table seats must be between 1 and 30." });
      }
      data.seats = req.body.seats;
    }

    if (req.body.status !== undefined) {
      if (!tableStatuses.includes(req.body.status)) {
        return res.status(400).json({ error: "Invalid table status." });
      }
      data.status = req.body.status;
    }

    if (Object.keys(data).length === 0) {
      return res.status(400).json({ error: "Provide at least one field to update." });
    }

    const table = await prisma.floorTable.update({ where: { id }, data });
    res.json({ table });
  } catch (error) {
    handleError(res, error);
  }
});

app.delete("/api/floor-plan/:id", requireAuth, async (req, res) => {
  try {
    const id = positiveId(req.params.id);
    if (!id) {
      return res.status(400).json({ error: "Invalid table id." });
    }

    const existing = await prisma.floorTable.findFirst({
      where: { id, barId: req.session.barId },
    });

    if (!existing) {
      return res.status(404).json({ error: "Table not found." });
    }

    await prisma.floorTable.delete({ where: { id } });
    res.json({ message: "Table deleted." });
  } catch (error) {
    handleError(res, error);
  }
});

app.use("/api", (req, res) => {
  res.status(404).json({ error: "API endpoint not found." });
});

app.use((error, req, res, next) => {
  if (res.headersSent) return next(error);

  if (error.type === "entity.parse.failed") {
    return res.status(400).json({ error: "Request body contains invalid JSON." });
  }

  if (error.type === "entity.too.large") {
    return res.status(413).json({ error: "Request body is too large." });
  }

  console.error(error);
  return res.status(500).json({ error: "Something went wrong on the server." });
});

app.locals.close = async () => {
  await new Promise((resolve, reject) => {
    sessionStore.db.close((error) => (error ? reject(error) : resolve()));
  });
  await prisma.$disconnect();
};

// SERVER

const PORT = Number(process.env.PORT || 3000);

if (!Number.isInteger(PORT) || PORT < 1 || PORT > 65535) {
  throw new Error("PORT must be an integer between 1 and 65535.");
}

if (require.main === module) {
  const server = app.listen(PORT, () => {
    console.log(`BARMAN API running on port ${PORT}`);
  });

  let shuttingDown = false;
  const shutdown = (signal) => {
    if (shuttingDown) return;
    shuttingDown = true;
    console.log(`BARMAN API shutting down (${signal}).`);

    server.close((serverError) => {
      if (serverError) {
        console.error(serverError);
        process.exitCode = 1;
      }

      app.locals.close().catch((error) => {
        console.error(error);
        process.exitCode = 1;
      });
    });
  };

  process.once("SIGINT", () => shutdown("SIGINT"));
  process.once("SIGTERM", () => shutdown("SIGTERM"));
}

module.exports = app;
