export function collectionState(sort = '', direction = 'asc') {
  return { query: '', sort, direction, facets: {}, from: '', to: '', min: '', max: '', open: {} };
}
