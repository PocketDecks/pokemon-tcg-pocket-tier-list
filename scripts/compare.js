// Code-unit order, the order Array.prototype.sort applies with no comparator.
const byCodeUnit = (left, right) => (left < right ? -1 : left > right ? 1 : 0);

module.exports = { byCodeUnit };
