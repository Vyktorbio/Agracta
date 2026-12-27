/* Roda o Python publicado, com as mesmas versões WASM usadas no aparelho. */
const fs=require('fs'),path=require('path');
const {loadPyodide}=require('../estatistica/pyodide/pyodide.js');
(async()=>{
  const py=await loadPyodide({indexURL:path.resolve('estatistica/pyodide')});
  await py.loadPackage(['numpy','scipy','pandas','statsmodels']);
  py.FS.mkdirTree('/home/pyodide/bioengine');
  for(const name of fs.readdirSync('estatistica/bioengine').filter(n=>n.endsWith('.py'))){
    py.FS.writeFile('/home/pyodide/bioengine/'+name,fs.readFileSync('estatistica/bioengine/'+name,'utf8'));
  }
  await py.runPythonAsync(fs.readFileSync('tests/motor_blocos.py','utf8'));
  /* notas iguais só saíam com letras diferentes AQUI, no motor do navegador (26/12/2026) */
  await py.runPythonAsync(fs.readFileSync('tests/motor_notas_iguais.py','utf8'));
  await py.runPythonAsync(fs.readFileSync('tests/motor_tukey_transformado.py','utf8'));
  await py.runPythonAsync(fs.readFileSync('tests/motor_mistos.py','utf8'));
  await py.runPythonAsync(fs.readFileSync('tests/motor_entradas.py','utf8'));
  await py.runPythonAsync(fs.readFileSync('tests/motor_poder.py','utf8'));
  await py.runPythonAsync(fs.readFileSync('tests/motor_equivalencia.py','utf8'));
  await py.runPythonAsync(fs.readFileSync('tests/motor_dosecontinua.py','utf8'));
  await py.runPythonAsync(fs.readFileSync('tests/motor_rotas_novas.py','utf8'));
  await py.runPythonAsync(fs.readFileSync('tests/motor_forense.py','utf8'));
  await py.runPythonAsync(fs.readFileSync('tests/motor_forense_copias.py','utf8'));
  await py.runPythonAsync(fs.readFileSync('tests/motor_ajustes_medios.py','utf8'));
  await py.runPythonAsync(fs.readFileSync('tests/motor_logrank_arenas.py','utf8'));
  await py.runPythonAsync(fs.readFileSync('tests/motor_doseresposta.py','utf8'));
  await py.runPythonAsync(fs.readFileSync('tests/motor_micelial.py','utf8'));
  await py.runPythonAsync(fs.readFileSync('tests/motor_efeito_ambiente.py','utf8'));
  await py.runPythonAsync(fs.readFileSync('tests/motor_ancova_snk.py','utf8'));
  console.log('Motor Python: cálculos, blocos, faltantes, modelos, poder, equivalência, curva de dose, triagem forense, dose-resposta de Robertson et al., CE50 micelial, ANCOVA e SNK, tamanho de efeito e interação tratamento × local verificados.');
})().catch(e=>{console.error(e);process.exitCode=1;});
