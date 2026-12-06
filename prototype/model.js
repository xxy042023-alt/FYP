/* Shared demonstration rules. Demo identities, policies and credentials are disposable. */
(function (root) {
  const id = () => globalThis.crypto?.randomUUID?.() ||
    Array.from({ length: 24 }, () => (Math.random() * 16 | 0).toString(16)).join('');
  const prefix = 'GATEHOUSE-DEMO:';
  const error = (message) => { throw new Error(message); };
  const text = (value, limit = 100) => String(value ?? '').trim().slice(0, limit);
  const nowSlot = { id: 'now', label: 'Current demo slot', time: 'Available for entry now' };
  const laterSlot = { id: 'later', label: 'Next demo slot', time: 'For a future visit' };
  const slots = [nowSlot, laterSlot];
  const policyLimits = { ttl: [5, 300], timeout: [1, 10], unlock: [2, 30] };

  function seed(at = Date.now()) {
    return {
      revision: 0,
      userId: 'student',
      users: [
        { id: 'student', name: 'Alex Morgan', email: 'alex@example.test', status: 'Active', permissions: ['library', 'lab'], biometric: true },
        { id: 'new-student', name: 'Sam Rivera', email: 'sam@example.test', status: 'Pending', permissions: [], biometric: false, application: true }
      ],
      rooms: [
        { id: 'atlas', facility: 'library', name: 'Atlas Study Room', number: 'L2-04', capacity: 6, entry: 'Library East', book: true, open: true },
        { id: 'commons', facility: 'library', name: 'Library Commons', number: 'L1-01', capacity: 12, entry: 'Library North', book: false, open: true },
        { id: 'lab', facility: 'lab', name: 'Innovation Lab', number: 'T1-02', capacity: 8, entry: 'Lab West', book: true, open: true }
      ],
      bookings: [],
      tokens: [],
      events: [
        { id: 'sample-3', userId: 'student', roomId: 'commons', status: 'Approved', reason: 'Permission and facility rules satisfied.', type: 'Entry', time: at - 18 * 60000 },
        { id: 'sample-2', userId: 'student', roomId: 'atlas', status: 'Denied', reason: 'A current booking is required.', type: 'Booking', time: at - 63 * 60000 },
        { id: 'sample-1', userId: 'student', roomId: 'commons', status: 'Approved', reason: 'Permission and facility rules satisfied.', type: 'Entry', time: at - 26 * 3600000 }
      ],
      doors: {},
      policy: { ttl: 30, timeout: 3, unlock: 5 }
    };
  }

  function activeBooking(state, userId, roomId) {
    return state.bookings.find((item) => item.roomId === roomId && item.userId === userId && item.slot === 'now' && !item.cancelled);
  }

  function scan(state, input, at) {
    const room = state.rooms.find((item) => item.id === input.roomId);
    if (!room) error('Choose an entrance.');
    const code = text(input.code, 160);
    const token = code.startsWith(prefix) && state.tokens.find((item) => prefix + item.id === code);
    const user = token && state.users.find((item) => item.id === token.userId);
    const decision = { id: id(), roomId: room.id, userId: user?.id || null, status: 'Denied', type: 'Credential', reason: 'QR credential was not issued by this demo.', time: at };
    const deny = (type, reason) => Object.assign(decision, { type, reason });
    if (input.scenario === 'unreadable') deny('Unreadable', 'The QR could not be read. Present the code again.');
    else if (input.scenario === 'timeout') deny('Timeout', 'Verification timed out. A new scan is required.');
    else if (input.scenario === 'mismatch') deny('Response', 'The simulated authorization response does not match this entrance.');
    else if (!token || !user) { /* Keep the default denial. */ }
    else if (token.usedAt) deny('Replay', 'This QR has already been used. Generate a new code.');
    else if (token.expiresAt <= at) deny('Expiry', 'This QR has expired. Generate a new code.');
    else if (user.status !== 'Active' || !user.biometric) deny('Account', 'The account or demo device is inactive.');
    else if (token.roomId !== room.id) deny('Entrance', 'This QR was issued for a different entrance.');
    else if (!user.permissions.includes(room.facility)) deny('Permission', 'Your account has no permission for this facility.');
    else if (!room.open) deny('Hours', 'This facility is currently closed.');
    else if (room.book && !activeBooking(state, user.id, room.id)) deny('Booking', 'A current booking is required.');
    else {
      token.usedAt = at;
      const until = at + state.policy.unlock * 1000;
      state.doors[room.id] = { until, requestId: decision.id };
      Object.assign(decision, { status: 'Approved', type: 'Entry', reason: 'Permission and facility rules satisfied.' });
    }
    state.events.unshift(decision);
    return decision;
  }

  function apply(state, action, input = {}, at = Date.now()) {
    const user = state.users.find((item) => item.id === input.userId);
    const room = state.rooms.find((item) => item.id === input.roomId);
    let result;
    switch (action) {
      case 'register': {
        const name = text(input.name, 60);
        const email = text(input.email, 80).toLowerCase();
        if (!name || !/^[a-z0-9][a-z0-9._+-]*@example\.test$/.test(email)) error('Enter a sample name and an @example.test email.');
        if (state.users.some((item) => item.email === email)) error('This sample email already has an account or application.');
        result = { id: id(), name, email, status: 'Pending', permissions: [], biometric: false, application: true };
        state.users.push(result);
        break;
      }
      case 'review':
        if (user?.status !== 'Pending') error('This application has already been reviewed.');
        if (!['Active', 'Rejected'].includes(input.status)) error('Choose a decision.');
        user.status = input.status;
        break;
      case 'account':
        if (!user || !['Active', 'Suspended'].includes(user.status)) error('Choose a registered account.');
        user.status = user.status === 'Active' ? 'Suspended' : 'Active';
        break;
      case 'permission':
        if (!user || !['Active', 'Suspended'].includes(user.status)) error('Choose a registered account.');
        if (!state.rooms.some((item) => item.facility === input.facility)) error('Invalid facility.');
        user.permissions = user.permissions.includes(input.facility)
          ? user.permissions.filter((facility) => facility !== input.facility)
          : [...user.permissions, input.facility];
        break;
      case 'biometric':
        if (user?.status !== 'Active') error('An active account is required.');
        user.biometric = !user.biometric;
        if (!user.biometric) state.tokens = state.tokens.filter((item) => item.userId !== user.id || item.usedAt);
        break;
      case 'booking':
        if (!room?.book || user?.status !== 'Active' || !user.permissions.includes(room.facility) || !room.open) error('This room is not available to your account.');
        if (!slots.some((item) => item.id === input.slot)) error('Choose a time slot.');
        if (state.bookings.some((item) => item.roomId === room.id && item.slot === input.slot && !item.cancelled)) error('This time slot was already booked.');
        result = { id: id(), userId: user.id, roomId: room.id, slot: input.slot, time: at, cancelled: false };
        state.bookings.unshift(result);
        break;
      case 'cancel': {
        const booking = state.bookings.find((item) => item.id === input.bookingId && item.userId === user?.id && !item.cancelled);
        if (!booking || user.status !== 'Active') error('This booking is unavailable.');
        booking.cancelled = true;
        break;
      }
      case 'issue':
        if (user?.status !== 'Active' || !user.biometric || input.biometric !== 'demo-pass') error('Complete the demo biometric check first.');
        if (!room) error('Choose an entrance.');
        result = { id: id(), userId: user.id, roomId: room.id, expiresAt: at + state.policy.ttl * 1000, usedAt: null };
        state.tokens.unshift(result);
        result = { ...result, code: prefix + result.id };
        break;
      case 'scan':
        result = scan(state, input, at);
        break;
      case 'room':
        if (!room) error('Unknown room.');
        room.open = !room.open;
        break;
      case 'policy': {
        const policy = {};
        for (const [key, [min, max]] of Object.entries(policyLimits)) {
          const value = Number(input[key]);
          if (!Number.isInteger(value) || value < min || value > max) error('Enter whole seconds within the displayed ranges.');
          policy[key] = value;
        }
        state.policy = policy;
        break;
      }
      case 'reset':
        Object.assign(state, seed(at), { revision: state.revision });
        break;
      default:
        error('Unknown demonstration action.');
    }
    state.revision++;
    return result;
  }

  const model = { seed, apply, slots, policyLimits };
  if (typeof module === 'object') module.exports = model;
  else root.DemoModel = model;
}(globalThis));
