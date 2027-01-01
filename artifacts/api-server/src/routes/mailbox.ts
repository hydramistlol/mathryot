export function mailbox(value: string) {
  return (
    value.length <= 254 &&
    /^[a-z0-9_+%.~-]+@[a-z0-9-]+(?:\.[a-z0-9-]+)+$/i.test(value)
  );
}
