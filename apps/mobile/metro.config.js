// Sentry's Metro config = Expo's default plus debug IDs, so crash stack traces map back to source.
const { getSentryExpoConfig } = require('@sentry/react-native/metro');

module.exports = getSentryExpoConfig(__dirname);
