require("dotenv").config();
const { initDb } = require("../db");

initDb();
console.log("Database initialized");
