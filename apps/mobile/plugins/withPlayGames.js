// Adds the Play Games Services App ID (the numeric games project id from Play Console) to the
// Android manifest, which the Play Games SDK reads when it initializes.
const { AndroidConfig, withAndroidManifest, withStringsXml } = require('expo/config-plugins');

module.exports = function withPlayGames(config, { appId }) {
  if (!/^\d+$/.test(String(appId))) throw new Error('withPlayGames: appId must be the numeric games App ID');
  config = withStringsXml(config, (c) => {
    c.modResults = AndroidConfig.Strings.setStringItem(
      [{ $: { name: 'game_services_project_id', translatable: 'false' }, _: String(appId) }],
      c.modResults,
    );
    return c;
  });
  return withAndroidManifest(config, (c) => {
    const app = AndroidConfig.Manifest.getMainApplicationOrThrow(c.modResults);
    AndroidConfig.Manifest.addMetaDataItemToMainApplication(app, 'com.google.android.gms.games.APP_ID', '@string/game_services_project_id');
    return c;
  });
};
