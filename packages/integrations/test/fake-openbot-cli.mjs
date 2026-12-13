// CLI falso que imita a interface real do openbot-cli.mjs (somente para testes).
// Comportamento controlado pelo nome do agente: "ok", "falha", "pessoa", "lento".
const [cmd, agent] = process.argv.slice(2);
if (cmd === 'list') {
  process.stdout.write(JSON.stringify([{ name: 'ok' }, { name: 'falha' }]));
  process.exit(0);
}
if (cmd !== 'run') process.exit(2);
let input = '';
process.stdin.on('data', (d) => {
  input += d;
});
process.stdin.on('end', () => {
  if (agent === 'ok') {
    process.stdout.write(JSON.stringify({ status: 'done', echo: input.trim(), args: process.argv.slice(4) }));
    process.exit(0);
  }
  if (agent === 'pessoa') process.exit(3);
  if (agent === 'falha') {
    process.stderr.write('recusado');
    process.exit(1);
  }
  process.exit(5);
});
