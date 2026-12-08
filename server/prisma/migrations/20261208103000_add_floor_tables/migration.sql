CREATE TABLE "FloorTable" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "barId" INTEGER NOT NULL,
    "name" TEXT NOT NULL,
    "seats" INTEGER NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'AVAILABLE',
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "FloorTable_barId_fkey" FOREIGN KEY ("barId") REFERENCES "Bar" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE UNIQUE INDEX "FloorTable_barId_name_key" ON "FloorTable"("barId", "name");

CREATE INDEX "FloorTable_barId_status_idx" ON "FloorTable"("barId", "status");
