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

  test('a published dataset is read from the pipeline, whatever the trailing slash', () => {
    process.env = { ...env, REACT_APP_DATA_BASE_URL: 'https://d1.cloudfront.net/v1/' };
    expect(load().datasetUrl('jobs.csv')).toBe('https://d1.cloudfront.net/v1/jobs.csv');
  });

  test('a file shipped with the site carries the build stamp', () => {
    process.env = { ...env, PUBLIC_URL: '', REACT_APP_BUILD_ID: 'b7' };
    expect(load().dataUrl('/recent-jobs.csv')).toBe('/recent-jobs.csv?v=b7');
  });
});
