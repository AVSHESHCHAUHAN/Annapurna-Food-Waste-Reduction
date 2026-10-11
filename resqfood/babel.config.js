module.exports = function (api) {
  api.cache(true);
  return {
    presets: ['babel-preset-expo'],
    // Reanimated 4 ships its worklets transform in a separate package.
    // This plugin MUST stay last in the list.
    plugins: ['react-native-worklets/plugin'],
  };
};
