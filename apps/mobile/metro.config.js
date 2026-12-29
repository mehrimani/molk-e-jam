const path = require('path');
const { getDefaultConfig } = require('expo/metro-config');

const projectRoot = __dirname;
const workspaceRoot = path.resolve(projectRoot, '../..');
const srcRoot = path.resolve(projectRoot, 'src');

const config = getDefaultConfig(projectRoot);
config.watchFolders = [workspaceRoot];
config.resolver.nodeModulesPaths = [
  path.resolve(projectRoot, 'node_modules'),
  path.resolve(workspaceRoot, 'node_modules')
];

const defaultResolveRequest = config.resolver.resolveRequest;
config.resolver.resolveRequest = (context, moduleName, platform) => {
  const rewritten = moduleName.startsWith('@/')
    ? path.join(srcRoot, moduleName.slice(2))
    : moduleName;
  if (defaultResolveRequest) {
    return defaultResolveRequest(context, rewritten, platform);
  }
  return context.resolveRequest(context, rewritten, platform);
};

module.exports = config;
