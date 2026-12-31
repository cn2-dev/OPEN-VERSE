// Stub for @dr.pogodin/react-native-fs
// React Native 0.81.6 codegen doesn't support ArrayBuffer in native module specs,
// so we provide a JS-only stub that resolves all imports without native codegen.

export const RNFS = {
  readFile: async () => '',
  readFileAssets: async () => '',
  exists: async () => false,
  stat: async () => ({}),
  mkdir: async () => {},
  moveFile: async () => ({}),
  copyFile: async () => ({}),
  unlink: async () => ({}),
  writeFile: async () => {},
  appendFile: async () => {},
  hash: async () => '',
  pathForBundle: () => '',
  pathForGroup: () => '',
  CachesDirectoryPath: '',
  DocumentDirectoryPath: '',
  ExternalDirectoryPath: '',
  ExternalStorageDirectoryPath: '',
  LibraryDirectoryPath: '',
  PicturesDirectoryPath: '',
  TemporaryDirectoryPath: '',
};

export default RNFS;
