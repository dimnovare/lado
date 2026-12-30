// A test never talks to the world: no register, no mail service, no reader. Tests hand in their own stand-in instead.
globalThis.fetch = async (to) => { throw new Error(`a test tried to reach ${to instanceof Request ? to.url : to}`); };
