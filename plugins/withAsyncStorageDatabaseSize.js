const { withGradleProperties } = require('expo/config-plugins');

const DATABASE_SIZE_PROPERTY = 'AsyncStorage_db_size_in_MB';

/**
 * Raises the size limit of AsyncStorage's database on Android (6 MB by default), shared by
 * every key. The YouTube cache lives there; past the limit, every write fails. The limit is a
 * ceiling, not space taken up front. iOS has no such limit.
 *
 * @param {import('expo/config').ExpoConfig} config
 * @param {{ sizeInMegabytes: number }} options
 */
function withAsyncStorageDatabaseSize(config, { sizeInMegabytes }) {
  if (!Number.isInteger(sizeInMegabytes) || sizeInMegabytes <= 0) {
    throw new Error(`${DATABASE_SIZE_PROPERTY} must be a positive whole number of megabytes.`);
  }

  return withGradleProperties(config, (gradleConfig) => {
    gradleConfig.modResults = gradleConfig.modResults.filter(
      (item) => !(item.type === 'property' && item.key === DATABASE_SIZE_PROPERTY),
    );
    gradleConfig.modResults.push({
      type: 'property',
      key: DATABASE_SIZE_PROPERTY,
      value: String(sizeInMegabytes),
    });
    return gradleConfig;
  });
}

module.exports = withAsyncStorageDatabaseSize;
