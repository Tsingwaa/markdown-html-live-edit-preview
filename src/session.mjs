import { replace } from "./core.mjs";

// A rendered block keeps its original version and ID while the IDE advances
// through our own edits. Only one range can move until we render again.
export function editingSession(source, version, ranges) {
  let expected = version,
    current = source,
    selected,
    end;
  return {
    async apply(message, document, write) {
      const { id } = message;
      if (
        document.isClosed ||
        document.version !== expected ||
        (selected !== undefined && selected !== id)
      )
        return false;
      const edit = replace(source, version, ranges, message, document.eol);
      if (!edit) return false;
      selected = id;
      edit.end = end ?? edit.end;
      if (current.slice(edit.start, edit.end) === edit.text) return true;
      const next =
        current.slice(0, edit.start) + edit.text + current.slice(edit.end);
      if (
        !(await write(edit)) ||
        document.isClosed ||
        document.version !== expected + 1 ||
        document.getText() !== next
      )
        return false;
      current = next;
      expected = document.version;
      end = edit.start + edit.text.length;
      return true;
    },
  };
}
export function serial(onError) {
  let tail = Promise.resolve();
  return (task) => (tail = tail.then(task).catch(onError));
}
