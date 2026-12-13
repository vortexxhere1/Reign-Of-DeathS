const http = require('http');

http.createServer((req, res) => {
  res.writeHead(200, { 'Content-Type': 'text/plain; charset=utf-8' });
  res.end('Bot aktif');
}).listen(process.env.PORT || 10000, '0.0.0.0', () => console.log('Web sunucusu açık'));