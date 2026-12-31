/** After a number other than one an Estonian word changes: 1 küsimus, 5 küsimust. */
export const p = (n: number, one: string, more: string) => `${n} ${n === 1 ? one : more}`;
