/**
 * Seed demo agents into DB (agents table) if empty.
 */
const agentModel = require("../models/agentModel");
const { AGENTS } = require("../data/agentsSeed");

async function main() {
  try {
    const res = await agentModel.seedAgentsIfEmpty(AGENTS);
    if (res.skipped) {
      console.log("Agents seed skipped (table not empty).");
    } else {
      console.log(`Seeded ${res.seeded} agents.`);
    }
  } catch (err) {
    console.error("Seed agents failed:", err.message);
    process.exitCode = 1;
  } finally {
    // agentModel uses pool; close via config pool end by requiring db directly.
    try {
      const { pool } = require("../config/db");
      await pool.end();
    } catch {}
  }
}

main();

