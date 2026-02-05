module.exports = {
  transform: {
    '^.+\.(js|jsx)$': 'babel-jest',
    '^.+\.css$': 'jest-transform-css'
  },
  moduleNameMapper: {
    '\.(css|less|sass|scss)$': 'identity-obj-proxy',
    '^react$': '<rootDir>/node_modules/react',
    '^react-dom$': '<rootDir>/node_modules/react-dom'
  },
  testEnvironment: 'jsdom',
  moduleDirectories: ['node_modules', '<rootDir>/node_modules'],
  setupFilesAfterEnv: ['<rootDir>/jest.setup.js']
};