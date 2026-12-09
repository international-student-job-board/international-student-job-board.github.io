export {};

const load = () => {
  let mod: typeof import('./dataUrl') | undefined;
  jest.isolateModules(() => {
    mod = require('./dataUrl');
  });
  return mod!;
};

describe('where the data comes from', () => {
  const env = process.env;
  afterEach(() => {
    process.env = env;
  });

  test('a published dataset is read from the site itself, with the build stamp', () => {
    process.env = { ...env, PUBLIC_URL: '', REACT_APP_BUILD_ID: 'b7' };
    expect(load().datasetUrl('jobs.csv')).toBe('/data/jobs.csv?v=b7');
  });

  test('a file shipped with the site carries the build stamp', () => {
    process.env = { ...env, PUBLIC_URL: '', REACT_APP_BUILD_ID: 'b7' };
    expect(load().dataUrl('/recent-jobs.csv')).toBe('/recent-jobs.csv?v=b7');
  });
});
