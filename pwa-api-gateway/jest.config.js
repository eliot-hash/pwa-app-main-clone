const path = require('path');

module.exports = {
    displayName: 'pwa-api-gateway',
    testTimeout: 30000,
    preset: 'ts-jest',
    testEnvironment: 'node',
    rootDir: '.',
    roots: ['<rootDir>/src'],
    testRegex: '.*\\.spec\\.ts$',
    moduleFileExtensions: ['js', 'json', 'ts'],

    transform: {
        '^.+\\.(t|j)s$': [
            'ts-jest',
            {
                tsconfig: path.resolve(__dirname, './tsconfig.test.json'),
            },
        ],
    },

    moduleDirectories: ['node_modules', '<rootDir>'],
    coveragePathIgnorePatterns: [
        '/node_modules/',
        '/dist/',
    ],
};
