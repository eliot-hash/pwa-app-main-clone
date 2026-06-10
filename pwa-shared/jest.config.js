const path = require('path');

module.exports = {
    displayName: 'shared',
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

    moduleDirectories: ['node_modules', '<rootDir>/../node_modules'],
    coveragePathIgnorePatterns: ['/node_modules/', '/dist/'],
};
