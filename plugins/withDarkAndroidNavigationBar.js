const { AndroidConfig, withAndroidStyles } = require('expo/config-plugins');

/**
 * Theme attributes that keep Android's navigation buttons light and drawn straight on the app.
 *
 * With edge to edge, React Native asks Android to keep the navigation bar contrasting with the
 * content. On a phone using the light system theme, Android then paints a nearly opaque white
 * strip with dark buttons under the dark app (seen on a Redmi Note with 3-button navigation).
 * Turning that off lets the app's own dark background (the tab bar, or the navigation bar scrim)
 * show behind the buttons, and light buttons stay readable on it in every system theme.
 */
const NAVIGATION_BAR_THEME_ATTRIBUTES = [
  { name: 'android:enforceNavigationBarContrast', value: 'false', targetApi: '29' },
  { name: 'android:windowLightNavigationBar', value: 'false', targetApi: '27' },
];

/** @param {import('expo/config').ExpoConfig} config */
function withDarkAndroidNavigationBar(config) {
  return withAndroidStyles(config, (stylesConfig) => {
    stylesConfig.modResults = NAVIGATION_BAR_THEME_ATTRIBUTES.reduce(
      (styles, attribute) =>
        AndroidConfig.Styles.assignStylesValue(styles, {
          add: true,
          parent: AndroidConfig.Styles.getAppThemeGroup(),
          ...attribute,
        }),
      stylesConfig.modResults,
    );
    return stylesConfig;
  });
}

module.exports = withDarkAndroidNavigationBar;
