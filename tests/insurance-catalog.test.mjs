import test from 'node:test';
import assert from 'node:assert/strict';
import {insuranceCatalog,searchCatalog,productById} from '../src/insuranceCatalog.ts';
test('exact inventory from dedicated Advisers pages',()=>{
 assert.equal(insuranceCatalog.length,19);
 assert.equal(new Set(insuranceCatalog.map(p=>p.id)).size,19);
 assert.deepEqual(searchCatalog('','personas').map(p=>p.name),['Seguro de vida','Seguro de salud','Seguro vehicular','Seguro hogar','SOA','Seguro de viajes','Accidentes personales']);
 assert.deepEqual(searchCatalog('','empresas').map(p=>p.name),['Seguro vehicular','Seguro contra robos','Seguro agrícola','Seguro gastos médicos','Micro-Seguro','Seguro maquinarias','Seguro transportes','Seguro D&O','Seguro RC Profesional E&O','Seguro incendios y líneas aliadas','Responsabilidad civil','Seguro contratista','Seguro todo riesgo de construcción']);
 assert.deepEqual(insuranceCatalog.filter(p=>p.audiences.length===2).map(p=>p.id),['AUTO']);
});
test('search respects segment and accents, without extra products',()=>{
 assert.equal(searchCatalog('agricola','personas').length,0);
 assert.equal(searchCatalog('agricola','empresas')[0].id,'AGRICULTURE');
 assert.equal(searchCatalog('cibernetico').length,0);
 assert.equal(searchCatalog('soa')[0].id,'VEHICLE_MANDATORY');
});
test('existing specialized issuance workflow is unchanged',()=>{
 assert.deepEqual(insuranceCatalog.filter(p=>p.flow==='vehicle-mandatory').map(p=>p.id),['VEHICLE_MANDATORY']);
 assert.equal(productById('VEHICLE_MANDATORY').name,'SOA');
});

import {carrierProducts,productsForCarrier,productForCarrier,productGroupsForCarrier,isCarrierProductName} from '../src/carrierCatalog.ts';
test('catalogue supplied by ACOS includes 112 products across exactly five insurers',()=>{
 assert.deepEqual(Object.fromEntries(Object.entries(carrierProducts).map(([id,products])=>[id,products.length])),{lafise:29,america:20,iniser:30,mapfre:23,assa:10});
 const all=Object.values(carrierProducts).flat();
 assert.equal(new Set(all.map(p=>p.id)).size,112);
 for(const [id,products] of Object.entries(carrierProducts)){
  assert.deepEqual(productGroupsForCarrier(id).flatMap(g=>g.products),products);
  assert.equal(new Set(products.map(p=>p.name)).size,products.length);
  assert.equal(products.filter(p=>p.flow==='vehicle-mandatory').length,1);
  assert.ok(products.every(p=>p.name.trim()===p.name&&p.name.length<=100));
 }
});
test('carrier-first product selection never exposes another insurer’s inventory',()=>{
 const gold=productsForCarrier('lafise').find(p=>p.name==='Vida Seguro Gold (VSG)');
 assert.ok(gold);
 assert.equal(productForCarrier('lafise',gold.id),gold);
 assert.equal(productForCarrier('iniser',gold.id),undefined);
 assert.equal(isCarrierProductName('assa',gold.name),false);
 assert.equal(isCarrierProductName('lafise',gold.name),true);
 assert.equal(isCarrierProductName('iniser','Seguro agrícola'),true);
 assert.equal(isCarrierProductName('mapfre','Seguro agrícola'),false);
 assert.equal(productsForCarrier('assa')[0].name,'02BR');
 assert.deepEqual(productsForCarrier(''),[]);
 assert.deepEqual(productsForCarrier('toString'),[]);
});
test('same product name remains isolated by carrier and existing ramos select the right form',()=>{
 const life=productsForCarrier('iniser').find(p=>p.name==='Vida individual');
 assert.equal(life.requirementKey,'LIFE');
 assert.equal(life.flow,'review');
 assert.equal(productForCarrier('america',life.id),undefined);
 assert.equal(productsForCarrier('mapfre').find(p=>p.name.includes('SORCV')).flow,'vehicle-mandatory');
 assert.equal(productsForCarrier('mapfre').find(p=>p.name.includes('matrícula extranjera')).flow,'review');
 assert.equal(productsForCarrier('iniser').find(p=>p.name.includes('RCAP')).flow,'review');
});
