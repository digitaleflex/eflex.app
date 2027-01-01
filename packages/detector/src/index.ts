export * from './types.js';
export {
  detect,
  detectApplication,
  normalizeFiles,
  normalizePath,
  isIgnoredPath,
  IGNORED_SEGMENTS,
} from './detect.js';
export { walkRepository } from './walk.js';
export {
  detectApplications,
  normalizeApplicationName,
  DEFAULT_APPLICATION_DEPTH,
  MAX_APPLICATION_NAME_LENGTH,
} from './applications.js';
export type {
  DetectedApplication,
  DetectApplicationsOptions,
} from './applications.js';
export {
  BASE_CONFIDENCE,
  clampConfidence,
  roundTwo,
  scoreConfidence,
} from './confidence.js';
export {
  nodeRuntime,
  phpRuntime,
  pythonRuntime,
  parseNodeMajor,
  parsePythonVersion,
  parseGoVersion,
  goRuntime,
} from './versions.js';

export {
  SUPPORT_MATRIX,
  supportFor,
  certifiedFrameworks,
  partialFrameworks,
  unsupportedFrameworks,
  matrixSize,
  type SupportEntry,
} from './support-matrix.js';
