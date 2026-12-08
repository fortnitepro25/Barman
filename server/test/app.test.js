const assert = require("node:assert/strict");
const { after, before, test } = require("node:test");
const app = require("../src/app");
const prisma = require("../src/db");

let server;
let baseUrl;
let cookie;

before(async () => {
  await prisma.$connect();
  server = app.listen(0);
  await new Promise((resolve) => server.once("listening", resolve));
  baseUrl = `http://127.0.0.1:${server.address().port}/api`;
});

after(async () => {
  if (server) {
    await new Promise((resolve, reject) => {
      server.close((error) => (error ? reject(error) : resolve()));
    });
  }

  await app.locals.close();
});

async function request(path, { method = "GET", body, authenticated = true } = {}) {
  const headers = {};
  const options = { method, headers };

  if (body !== undefined) {
    headers["Content-Type"] = "application/json";
    options.body = JSON.stringify(body);
  }

  if (authenticated && cookie) {
    headers.Cookie = cookie;
  }

  const response = await fetch(`${baseUrl}${path}`, options);
  const setCookie = response.headers.get("set-cookie");
  if (setCookie) cookie = setCookie.split(";")[0];
  return response;
}

async function responseJson(response) {
  return response.json();
}

test("API supports the authenticated venue-management lifecycle", async () => {
  const health = await request("/health", { authenticated: false });
  assert.equal(health.status, 200);
  assert.deepEqual(await responseJson(health), {
    status: "ok",
    application: "BARMAN",
  });

  const databaseHealth = await request("/health/database", { authenticated: false });
  assert.equal(databaseHealth.status, 200);

  const unauthorized = await request("/reservations", { authenticated: false });
  assert.equal(unauthorized.status, 401);

  const malformedJson = await fetch(`${baseUrl}/auth/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: "{",
  });
  assert.equal(malformedJson.status, 400);
  assert.deepEqual(await responseJson(malformedJson), {
    error: "Request body contains invalid JSON.",
  });

  const badSetupCode = await request("/auth/register", {
    method: "POST",
    authenticated: false,
    body: {
      name: "First Owner",
      email: "first@example.test",
      password: "example-password",
      barName: "First Bar",
      setupCode: "incorrect",
    },
  });
  assert.equal(badSetupCode.status, 403);

  const registration = await request("/auth/register", {
    method: "POST",
    authenticated: false,
    body: {
      name: "First Owner",
      email: "FIRST@example.test",
      password: "example-password",
      barName: "First Café",
      setupCode: process.env.SETUP_CODE,
    },
  });
  assert.equal(registration.status, 201);
  const registered = await responseJson(registration);
  assert.equal(registered.user.email, "first@example.test");
  assert.equal(registered.user.passwordHash, undefined);
  assert.equal(registered.bar.slug, "first-cafe");

  const session = await request("/auth/me");
  assert.equal(session.status, 200);
  assert.equal((await responseJson(session)).user.name, "First Owner");
  assert.equal((await request("/bar")).status, 200);

  const menuCreation = await request("/menu", {
    method: "POST",
    body: { name: "House lemonade", priceCents: 650, category: "Drinks" },
  });
  assert.equal(menuCreation.status, 201);
  const menuItem = (await responseJson(menuCreation)).menuItem;

  const invalidMenuUpdate = await request(`/menu/${menuItem.id}`, {
    method: "PATCH",
    body: { available: "false" },
  });
  assert.equal(invalidMenuUpdate.status, 400);

  const menuUpdate = await request(`/menu/${menuItem.id}`, {
    method: "PATCH",
    body: { available: false },
  });
  assert.equal((await responseJson(menuUpdate)).menuItem.available, false);
  const ownershipMenuCreation = await request("/menu", {
    method: "POST",
    body: { name: "Owner-only item", priceCents: 500 },
  });
  assert.equal(ownershipMenuCreation.status, 201);
  const ownershipMenuItem = (await responseJson(ownershipMenuCreation)).menuItem;

  const eventCreation = await request("/events", {
    method: "POST",
    body: {
      title: "Friday Sessions",
      startsAt: new Date(Date.now() + 86400000).toISOString(),
      published: true,
    },
  });
  assert.equal(eventCreation.status, 201);
  const event = (await responseJson(eventCreation)).event;

  const publicVenue = await request("/public/first-cafe", { authenticated: false });
  assert.equal(publicVenue.status, 200);
  const publicData = (await responseJson(publicVenue)).bar;
  assert.deepEqual(publicData.menuItems.map((item) => item.name), ["Owner-only item"]);
  assert.equal(publicData.events[0].title, "Friday Sessions");
  assert.equal(publicData.ownerId, undefined);

  const publicReservation = await request("/public/first-cafe/reservations", {
    method: "POST",
    authenticated: false,
    body: {
      customerName: "Public Guest",
      customerEmail: "public@example.test",
      reservationAt: new Date(Date.now() + 259200000).toISOString(),
      guestCount: 2,
    },
  });
  assert.equal(publicReservation.status, 201);

  const floorPlanCreation = await request("/floor-plan", {
    method: "POST",
    body: { name: "T-01", seats: 4 },
  });
  assert.equal(floorPlanCreation.status, 201);
  const table = (await responseJson(floorPlanCreation)).table;

  const floorPlanUpdate = await request(`/floor-plan/${table.id}`, {
    method: "PATCH",
    body: { status: "RESERVED" },
  });
  assert.equal((await responseJson(floorPlanUpdate)).table.status, "RESERVED");
  const duplicateTable = await request("/floor-plan", {
    method: "POST",
    body: { name: "T-01", seats: 4 },
  });
  assert.equal(duplicateTable.status, 409);

  const reservationCreation = await request("/reservations", {
    method: "POST",
    body: {
      customerName: "Guest One",
      customerEmail: "guest@example.test",
      reservationAt: new Date(Date.now() + 172800000).toISOString(),
      guestCount: 3,
      notes: "Window seat",
    },
  });
  assert.equal(reservationCreation.status, 201);
  const reservation = (await responseJson(reservationCreation)).reservation;

  const reservationUpdate = await request(`/reservations/${reservation.id}`, {
    method: "PATCH",
    body: { status: "CONFIRMED" },
  });
  assert.equal((await responseJson(reservationUpdate)).reservation.status, "CONFIRMED");
  const reservations = await request("/reservations");
  assert.equal((await responseJson(reservations)).reservations.length, 2);

  const menuDelete = await request(`/menu/${menuItem.id}`, { method: "DELETE" });
  assert.equal(menuDelete.status, 200);
  const eventDelete = await request(`/events/${event.id}`, { method: "DELETE" });
  assert.equal(eventDelete.status, 200);
  const tableDelete = await request(`/floor-plan/${table.id}`, { method: "DELETE" });
  assert.equal(tableDelete.status, 200);

  const venueUpdate = await request("/bar", {
    method: "PATCH",
    body: { description: "A neighborhood bar", accentColor: "#123456" },
  });
  assert.equal(venueUpdate.status, 200);
  assert.equal((await responseJson(venueUpdate)).bar.accentColor, "#123456");

  const secondRegistration = await request("/auth/register", {
    method: "POST",
    authenticated: false,
    body: {
      name: "Second Owner",
      email: "second@example.test",
      password: "example-password",
      barName: "Second Bar",
      setupCode: process.env.SETUP_CODE,
    },
  });
  assert.equal(secondRegistration.status, 201);

  const secondOwnerMenu = await request("/menu");
  assert.deepEqual((await responseJson(secondOwnerMenu)).menuItems, []);

  const crossVenueUpdate = await request(`/menu/${ownershipMenuItem.id}`, {
    method: "PATCH",
    body: { name: "Not yours" },
  });
  assert.equal(crossVenueUpdate.status, 404);

  const logout = await request("/auth/logout", { method: "POST", body: {} });
  assert.equal(logout.status, 200);

  const expiredSession = await request("/auth/me");
  assert.equal(expiredSession.status, 401);

  const failedLogin = await request("/auth/login", {
    method: "POST",
    authenticated: false,
    body: { email: "second@example.test", password: "incorrect" },
  });
  assert.equal(failedLogin.status, 401);

  const apiNotFound = await request("/not-a-route", { authenticated: false });
  assert.equal(apiNotFound.status, 404);
  assert.deepEqual(await responseJson(apiNotFound), { error: "API endpoint not found." });
});
