// Loaded first by every test file (through helpers.js):
// same time zone as the app, fast bcrypt, no rate limits, no request log.
process.env.TZ = "Asia/Taipei";
process.env.NODE_ENV = "test";
