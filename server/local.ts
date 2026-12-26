/** Is this the address of a device in the same private network, or of this computer itself? */
export const isLocal = (address = '') => /^(127\.|10\.|192\.168\.|169\.254\.|172\.(1[6-9]|2\d|3[01])\.|::1$|f[cd][\da-f]{2}:|fe80:)/i.test(address.replace(/^::ffff:/i, ''));
