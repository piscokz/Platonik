export function createLoungeHub() {
  const clients = new Set();

  function formatEvent(eventName, payload) {
    return `event: ${eventName}\ndata: ${JSON.stringify(payload)}\n\n`;
  }

  function safeWrite(client, chunk) {
    try {
      if (!client.res.writableEnded && !client.res.destroyed) {
        client.res.write(chunk);
        return true;
      }
    } catch {
      // Ignore write errors on closing sockets.
    }
    return false;
  }

  function getOnlineCount() {
    return clients.size;
  }

  function broadcastPresence() {
    broadcast('presence', {
      onlineCount: clients.size,
      timestamp: new Date().toISOString()
    });
  }

  function broadcast(eventName, payload) {
    const formatted = formatEvent(eventName, payload);
    for (const client of clients) {
      const ok = safeWrite(client, formatted);
      if (!ok) {
        removeClient(client, false);
      }
    }
  }

  function removeClient(client, notify = true) {
    if (!clients.has(client)) return;
    clients.delete(client);
    clearInterval(client.keepAliveTimer);
    try {
      if (!client.res.writableEnded && !client.res.destroyed) {
        client.res.end();
      }
    } catch {
      // Ignore errors while ending dead streams.
    }
    if (notify) {
      broadcastPresence();
    }
  }

  function addClient(req, res, user = null) {
    res.writeHead(200, {
      'Content-Type': 'text/event-stream; charset=utf-8',
      'Cache-Control': 'no-cache, no-transform',
      Connection: 'keep-alive',
      'X-Accel-Buffering': 'no'
    });

    if (typeof res.flushHeaders === 'function') {
      res.flushHeaders();
    }

    const client = {
      res,
      userName: user ? user.displayName : 'Pengunjung',
      keepAliveTimer: null
    };

    client.keepAliveTimer = setInterval(() => {
      const ok = safeWrite(client, ': ping\n\n');
      if (!ok) {
        removeClient(client, true);
      }
    }, 20000);
    if (typeof client.keepAliveTimer.unref === 'function') {
      client.keepAliveTimer.unref();
    }

    clients.add(client);

    // Broadcast updated presence (includes this newly connected client).
    broadcastPresence();

    const cleanup = () => removeClient(client, true);
    req.on('close', cleanup);
    res.on('close', cleanup);

    return client;
  }

  function closeAll() {
    const snapshot = Array.from(clients);
    for (const client of snapshot) {
      removeClient(client, false);
    }
  }

  return {
    addClient,
    broadcast,
    getOnlineCount,
    closeAll
  };
}
