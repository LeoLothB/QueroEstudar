module.exports = {
  testEnvironment: "node",
  testMatch: ["**/__tests__/**/*.test.js"],
  collectCoverageFrom: [
    "backend/**/*.js",
    "scripts/**/*.js",
    "app/scripts/**/*.js",
    "!**/*.config.js"
  ]
};
