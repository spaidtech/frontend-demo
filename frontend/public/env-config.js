// Default local development runtime config.
// In production Docker containers, /docker-entrypoint.sh overwrites this file
// at container startup using the API_BASE_URL environment variable.
window.__ENV__ = {
  API_BASE_URL: '',
};
