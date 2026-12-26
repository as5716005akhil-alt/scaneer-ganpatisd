/**
 * withCleartextTraffic.js
 *
 * Expo Config Plugin that ensures:
 *  1. android:usesCleartextTraffic="true" is set in AndroidManifest.xml
 *  2. res/xml/network_security_config.xml is created to allow all HTTP traffic
 *  3. android:networkSecurityConfig="@xml/network_security_config" is set
 *
 * This plugin runs during `expo prebuild` (and therefore every EAS Build),
 * so the settings survive even when the android/ folder is regenerated from scratch.
 *
 * WHY THIS IS NEEDED:
 * The android/ folder is in .gitignore, so EAS Build runs `expo prebuild` to
 * regenerate native files. Without this plugin, the custom network_security_config.xml
 * and AndroidManifest changes are lost on every cloud build.
 */

const { withAndroidManifest, withDangerousMod, withGradleProperties } = require('@expo/config-plugins');
const fs = require('fs');
const path = require('path');

// Step 1: Write the network_security_config.xml file
function withNetworkSecurityConfig(config) {
  return withDangerousMod(config, [
    'android',
    async (config) => {
      const xmlDir = path.join(
        config.modRequest.platformProjectRoot,
        'app', 'src', 'main', 'res', 'xml'
      );

      if (!fs.existsSync(xmlDir)) {
        fs.mkdirSync(xmlDir, { recursive: true });
      }

      const xmlPath = path.join(xmlDir, 'network_security_config.xml');
      const xmlContent = `<?xml version="1.0" encoding="utf-8"?>
<network-security-config>
    <!-- Allow ALL cleartext (http://) traffic for any host: LAN, localhost, etc. -->
    <!-- Required for connecting to the local PC server over Wi-Fi in production APK builds. -->
    <base-config cleartextTrafficPermitted="true">
        <trust-anchors>
            <certificates src="system" />
            <certificates src="user" />
        </trust-anchors>
    </base-config>
</network-security-config>
`;
      fs.writeFileSync(xmlPath, xmlContent, 'utf-8');
      console.log('[withCleartextTraffic] Written network_security_config.xml');
      return config;
    },
  ]);
}

// Step 2: Add usesCleartextTraffic and networkSecurityConfig to AndroidManifest.xml
function withManifestCleartextTraffic(config) {
  return withAndroidManifest(config, async (config) => {
    const manifest = config.modResults;
    const application = manifest.manifest.application?.[0];

    if (!application) {
      console.warn('[withCleartextTraffic] Could not find <application> in AndroidManifest.xml');
      return config;
    }

    if (!application.$) application.$ = {};

    // Set usesCleartextTraffic="true"
    application.$['android:usesCleartextTraffic'] = 'true';

    // Set networkSecurityConfig reference
    application.$['android:networkSecurityConfig'] = '@xml/network_security_config';

    console.log('[withCleartextTraffic] AndroidManifest.xml updated: usesCleartextTraffic + networkSecurityConfig');
    return config;
  });
}

// Step 3: Ensure newArchEnabled is disabled so legacy native modules (ML Kit OCR) run stably
function withDisableNewArch(config) {
  return withGradleProperties(config, (config) => {
    config.modResults = config.modResults.filter(
      (item) => item.key !== 'newArchEnabled'
    );
    config.modResults.push({
      type: 'property',
      key: 'newArchEnabled',
      value: 'false',
    });
    console.log('[withCleartextTraffic] gradle.properties updated: newArchEnabled=false');
    return config;
  });
}

// Compose modifications together
module.exports = function withCleartextTraffic(config) {
  config = withNetworkSecurityConfig(config);
  config = withManifestCleartextTraffic(config);
  config = withDisableNewArch(config);
  return config;
};
