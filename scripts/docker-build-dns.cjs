const dns = require("dns");

dns.setServers(["1.1.1.1", "8.8.8.8"]);

const originalLookup = dns.lookup.bind(dns);
dns.lookup = function lookup(hostname, options, callback) {
    if (typeof options === "function") {
        callback = options;
        options = {};
    }
    const family = options && options.family === 6 ? 6 : 4;
    const resolve = family === 6 ? dns.resolve6 : dns.resolve4;
    resolve(hostname, (error, addresses) => {
        if (error || !addresses || addresses.length === 0) {
            originalLookup(hostname, options, callback);
            return;
        }
        if (options && options.all) {
            callback(
                null,
                addresses.map((address) => ({ address, family }))
            );
            return;
        }
        callback(null, addresses[0], family);
    });
};
