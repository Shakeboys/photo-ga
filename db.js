const path = require("path");
const Database = require("better-sqlite3");
const bcrypt = require("bcryptjs");

const dbPath = path.join(__dirname, "data.sqlite");
const db = new Database(dbPath);

function ensureColumn(table, column, definition) {
  const columns = db.prepare(`PRAGMA table_info(${table})`).all();
  const exists = columns.some((item) => item.name === column);
  if (!exists) {
    db.exec(`ALTER TABLE ${table} ADD COLUMN ${column} ${definition}`);
  }
}

function initDb() {
  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      username TEXT UNIQUE NOT NULL,
      password_hash TEXT NOT NULL,
      created_at TEXT DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS albums (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      slug TEXT UNIQUE NOT NULL,
      description TEXT DEFAULT '',
      cover_url TEXT DEFAULT '',
      sort_order INTEGER DEFAULT 0,
      is_public INTEGER DEFAULT 1,
      created_at TEXT DEFAULT CURRENT_TIMESTAMP,
      updated_at TEXT DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS photos (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      album_id INTEGER,
      title TEXT NOT NULL,
      slug TEXT UNIQUE NOT NULL,
      description TEXT DEFAULT '',
      image_url TEXT NOT NULL,
      cover_url TEXT DEFAULT '',
      tags TEXT DEFAULT '',
      shoot_date TEXT DEFAULT '',
      location TEXT DEFAULT '',
      camera TEXT DEFAULT '',
      sort_order INTEGER DEFAULT 0,
      published INTEGER DEFAULT 0,
      is_featured INTEGER DEFAULT 0,
      created_at TEXT DEFAULT CURRENT_TIMESTAMP,
      updated_at TEXT DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (album_id) REFERENCES albums(id) ON DELETE SET NULL
    );

    CREATE TRIGGER IF NOT EXISTS update_photos_updated_at
    AFTER UPDATE ON photos
    FOR EACH ROW
    BEGIN
      UPDATE photos SET updated_at = CURRENT_TIMESTAMP WHERE id = OLD.id;
    END;

    CREATE TRIGGER IF NOT EXISTS update_albums_updated_at
    AFTER UPDATE ON albums
    FOR EACH ROW
    BEGIN
      UPDATE albums SET updated_at = CURRENT_TIMESTAMP WHERE id = OLD.id;
    END;
  `);

  ensureColumn("photos", "album_id", "INTEGER");
  ensureColumn("photos", "is_featured", "INTEGER DEFAULT 0");
  db.prepare("UPDATE photos SET published = 1 WHERE published != 1").run();

  const count = db.prepare("SELECT COUNT(*) AS count FROM users").get().count;
  if (count === 0) {
    const defaultUser = process.env.ADMIN_USERNAME || "admin";
    const plainPassword = process.env.ADMIN_PASSWORD || "admin123";
    const hash = bcrypt.hashSync(plainPassword, 10);
    db.prepare("INSERT INTO users (username, password_hash) VALUES (?, ?)").run(defaultUser, hash);
  }

  const albumCount = db.prepare("SELECT COUNT(*) AS count FROM albums").get().count;
  if (albumCount === 0) {
    db.prepare(
      "INSERT INTO albums (name, slug, description, sort_order, is_public) VALUES (?, ?, ?, ?, ?)"
    ).run("Editorial Highlights", "editorial-highlights", "公开作品合集", 0, 1);
  }
}

module.exports = { db, initDb };
