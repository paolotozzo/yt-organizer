const { withGradleProperties } = require('expo/config-plugins');

const KOTLIN_VERSION_PROPERTY = 'android.kotlinVersion';

/**
 * Sets the Kotlin version the Android build compiles with (android/build.gradle reads
 * android.kotlinVersion). React Native pins 2.2.0, but Firebase Android BoM 35 (React Native
 * Firebase 27) ships libraries compiled with Kotlin 2.4, which a 2.2 compiler refuses to read.
 *
 * @param {import('expo/config').ExpoConfig} config
 * @param {{ version: string }} options
 */
function withKotlinVersion(config, { version }) {
  if (!/^\d+\.\d+\.\d+$/.test(version)) {
    throw new Error(`${KOTLIN_VERSION_PROPERTY} must look like 2.4.0, got "${version}".`);
  }

  return withGradleProperties(config, (gradleConfig) => {
    gradleConfig.modResults = gradleConfig.modResults.filter(
      (item) => !(item.type === 'property' && item.key === KOTLIN_VERSION_PROPERTY),
    );
    gradleConfig.modResults.push({ type: 'property', key: KOTLIN_VERSION_PROPERTY, value: version });
    return gradleConfig;
  });
}

module.exports = withKotlinVersion;
