/**
 * Application Configuration
 *
 * Central usage of environment variables and application constants.
 * Set VITE_API_BASE_URL in .env (or .env.production).
 * Defaults to http://localhost:8000 for local development.
 */
import axios from 'axios';

export const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || 'http://localhost:8000';

export const TIMEOUTS = {
  DEFAULT: 90_000,  // 90 s — allows for Athena cold-start on first query
  FILTER: 120_000,  // 120 s — filter-options scans full table (no date filter)
};

axios.defaults.timeout = TIMEOUTS.DEFAULT;
axios.defaults.baseURL = API_BASE_URL;
