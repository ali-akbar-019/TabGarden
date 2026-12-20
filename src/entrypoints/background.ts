export default defineBackground(() => {
  // Event handlers for tabs, sessions and restore are added in later chunks.
  // State is always read from storage, never kept only in memory, because
  // the background worker can be suspended and restarted at any time.
});
