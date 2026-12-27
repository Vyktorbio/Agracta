# -*- coding: utf-8 -*-
"""A hora que o proxy devolve e a de Sao Paulo, seja qual for o fuso do servidor.

   O servidor roda em UTC: a leitura das 09:30 saia escrita "12:30" no registro
   da aplicacao, e a chuva depois de uma aplicacao das 22:00 contava um dia a mais.
   Rodar: python3 tests/test_clima_fuso_proxy.py"""
import sys, time, importlib.util, os
from datetime import datetime, timedelta, timezone
RAIZ=os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
spec=importlib.util.spec_from_file_location('proxy', os.path.join(RAIZ,'ndvi-proxy.py'))
m=importlib.util.module_from_spec(spec); sys.modules['proxy']=m; spec.loader.exec_module(m)

falhas=[0]; passes=[0]
def eq(a,b,nome):
    if a==b: passes[0]+=1; print('  ok    '+nome)
    else:    falhas[0]+=1; print('  FALHA '+nome+'  (obtido %r, esperado %r)'%(a,b))

BR=timezone(timedelta(hours=-3))
def ecowitt(path, q):
    """Estacao de mentira: uma amostra a cada 5 min, temperatura = hora local."""
    d0=datetime.strptime(q['start_date'][:10],'%Y-%m-%d').replace(tzinfo=BR)
    ks=[int((d0+timedelta(minutes=5*i)).timestamp()) for i in range(288)]
    return {'outdoor':{'temperature':{'unit':'C','list':{str(k):str(round((k-ks[0])/3600.0,2)) for k in ks}}},
            'rainfall':{'daily':{'unit':'mm','list':{str(k):'0' for k in ks}}}}
m.ecowitt_get=ecowitt

for fuso in ('UTC','America/Sao_Paulo','Asia/Tokyo'):
    os.environ['TZ']=fuso; time.tzset(); m._pos_cache.clear()
    print('\nservidor em '+fuso)
    r=m.do_clima_history('AA','2026-08-10','09:31')
    eq((r['hora'],r['defasagem_s'],r['temp']['value']),('09:30',60,9.5),'09:31 devolve a leitura das 09:30, escrita 09:30')
    eq(m.do_clima_history('AA','2026-08-10','22:10')['hora'],'22:10','22:10 nao vira a madrugada do dia seguinte')
    p=m.do_clima_pos('AA','2026-08-10','22:00',48)
    eq((p['dias'],p['cobertura_pct']),(3,100),'48 h depois das 22:00 do dia 10 vao ate o dia 12')

print('\n%d ok, %d falha(s)'%(passes[0],falhas[0]))
sys.exit(1 if falhas[0] else 0)
