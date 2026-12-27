import { PORT, demo } from './src/server/config.mjs';
import { createApp } from './src/server/app.mjs';
import { createHttpServer } from './src/server/http.mjs';
const server = createHttpServer(createApp());
// A preview can issue codes on screen. Never bind it to a public interface.
const host = demo ? '127.0.0.1' : process.env.BIND_HOST || '127.0.0.1';
server.listen(Number(PORT), host, () => {
  console.log(
    'CampusHelp ' + (demo ? 'preview' : 'live') + ' on http://' + host + ':' + server.address().port,
  );
});
