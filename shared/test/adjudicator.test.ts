import { describe, expect, it } from 'vitest';
import {
  ARMY_ADJ, FLEET_ADJ, PROVINCES, adjudicateMovement, adjudicateRetreats, initialState, parseOrder,
  processPhase, botOrders, POWERS, type GameState, type Order, type Power, type Unit,
} from '../src';

const POW: Record<string, Power> = { A: 'AUS', E: 'ENG', F: 'FRA', G: 'GER', I: 'ITA', R: 'RUS', T: 'TUR' };

/** Lignes du type "E F nth - nwy". La première lettre désigne la puissance. */
function run(lines: string[]) {
  const units: Unit[] = [];
  const orders: Partial<Record<Power, Order[]>> = {};
  for (const l of lines) {
    const power = POW[l[0]];
    const { unit, order } = parseOrder(l.slice(2));
    units.push({ type: unit!, power, loc: (order as { loc: string }).loc });
    (orders[power] ??= []).push(order);
  }
  const state: GameState = { ...initialState(), units };
  const r = adjudicateMovement(state, orders);
  const res = (loc: string) => r.orders.find((o) => 'loc' in o.order && o.order.loc.split('/')[0] === loc)!;
  return { r, res, state };
}

describe('carte', () => {
  it('a 75 territoires et 34 centres', () => {
    expect(PROVINCES.length).toBe(75);
    expect(PROVINCES.filter((p) => p.sc).length).toBe(34);
  });
  it('adjacences connues', () => {
    for (const k of ARMY_ADJ.keys()) expect(PROVINCES.find((p) => p.id === k)?.type).not.toBe('sea');
    for (const k of FLEET_ADJ.keys()) expect(PROVINCES.find((p) => p.id === k.split('/')[0]), k).toBeTruthy();
    // chaque territoire est relié à quelque chose
    for (const p of PROVINCES) {
      const linked = ARMY_ADJ.has(p.id) || [...FLEET_ADJ.keys()].some((k) => k.split('/')[0] === p.id);
      expect(linked, p.id).toBe(true);
    }
  });
});

describe('DATC — bases', () => {
  it('6.A.1 déplacement vers un territoire non adjacent', () => {
    const { res } = run(['E F nth - pic']);
    expect(res('nth').result).toBe('invalid');
  });
  it('6.A.2 armée en mer', () => {
    expect(run(['E A lvp - iri']).res('lvp').result).toBe('invalid');
  });
  it('6.A.5 déplacement sur soi-même', () => {
    expect(run(['G A ber - ber']).res('ber').result).toBe('invalid');
  });
  it('6.A.11 rebond simple', () => {
    const { res } = run(['A A vie - tyr', 'I A ven - tyr']);
    expect(res('vie').result).toBe('bounce');
    expect(res('ven').result).toBe('bounce');
  });
  it('6.A.12 rebond à trois', () => {
    const { res } = run(['A A vie - tyr', 'G A mun - tyr', 'I A ven - tyr']);
    expect(['vie', 'mun', 'ven'].map((p) => res(p).result)).toEqual(['bounce', 'bounce', 'bounce']);
  });
});

describe('DATC — soutiens et délogements', () => {
  it('6.C.1 rotation à trois', () => {
    const { res } = run(['T F ank - con', 'T A con - smy', 'T A smy - ank']);
    expect(res('ank').result).toBe('ok');
    expect(res('con').result).toBe('ok');
    expect(res('smy').result).toBe('ok');
  });
  it('6.C.3 rotation bloquée par un rebond', () => {
    const { res } = run(['T F ank - con', 'T A con - smy', 'T A smy - ank', 'T A bul - con']);
    expect(res('ank').result).toBe('bounce');
    expect(res('con').result).toBe('bounce');
  });
  it('6.D.1 soutien en tenue', () => {
    const { res } = run(['A F adr S A tri - ven', 'A A tri - ven', 'I A ven H', 'I A tyr S A ven']);
    expect(res('tri').result).toBe('bounce');
  });
  it('6.D.2 un déplacement coupe le soutien en tenue', () => {
    const { res } = run(['A F adr S A tri - ven', 'A A tri - ven', 'A A vie - tyr', 'I A ven H', 'I A tyr S A ven']);
    expect(res('tri').result).toBe('ok');
    expect(res('ven').dislodged).toBe(true);
  });
  it('6.D.3 un déplacement coupe le soutien à l\'attaque', () => {
    const { res } = run(['A F adr S A tri - ven', 'A A tri - ven', 'I A ven H', 'I F ion - adr']);
    expect(res('adr').result).toBe('cut');
    expect(res('tri').result).toBe('bounce');
  });
  it('6.D.10 on ne peut pas se déloger soi-même', () => {
    const { res } = run(['G A ber H', 'G F kie - ber', 'G A mun S F kie - ber']);
    expect(res('kie').result).toBe('bounce');
  });
  it('6.D.13 soutien étranger contre sa propre unité inutile', () => {
    const { res } = run(['I A ven - tri', 'A F tri H', 'A A tyr S A ven - tri']);
    expect(res('ven').result).toBe('bounce');
  });
  it('6.D.15 l\'unité attaquée depuis la cible du soutien ne coupe pas', () => {
    const { res } = run(['R F con S F bla - ank', 'R F bla - ank', 'T F ank - con']);
    expect(res('con').result).toBe('ok');
    expect(res('bla').result).toBe('ok');
    expect(res('ank').dislodged).toBe(true);
  });
  it('6.D.17 délogement coupe le soutien (même depuis la cible)', () => {
    const { res } = run(['R F con S F bla - ank', 'R F bla - ank', 'T F ank - con', 'T A smy S F ank - con', 'T A arm - ank']);
    expect(res('con').result).toBe('cut');
    expect(res('bla').result).toBe('bounce');
  });
  it('6.E.1 face à face soutenu', () => {
    const { res } = run(['G A ber - pru', 'G F kie - ber', 'G A sil S A ber - pru', 'R A pru - ber']);
    expect(res('ber').result).toBe('ok');
    expect(res('pru').dislodged).toBe(true);
    expect(res('kie').result).toBe('ok');
  });
  it('6.E.2 pas de délogement de sa propre unité en face à face', () => {
    const { res } = run(['G A ber - kie', 'G F kie - ber', 'G A mun S F kie - ber']);
    expect(res('ber').result).toBe('bounce');
    expect(res('kie').result).toBe('bounce');
  });
  it('6.E.15 le face à face amical', () => {
    const { res } = run([
      'E F hol S A ruh - kie', 'E A ruh - kie',
      'F F kie - ber', 'F A mun S F kie - ber', 'F A sil S F kie - ber',
      'G F ber - kie', 'G F den S F ber - kie', 'G F hel S F ber - kie',
      'R F bal S A pru - ber', 'R A pru - ber',
    ]);
    for (const p of ['ruh', 'kie', 'ber', 'pru']) expect(res(p).result, p).toBe('bounce');
  });
});

describe('DATC — convois', () => {
  it('convoi simple', () => {
    const { res } = run(['E A lon - nwy', 'E F nth C A lon - nwy']);
    expect(res('lon').result).toBe('ok');
  });
  it('6.F.2 armée sans convoi', () => {
    expect(run(['E A lon - nwy']).res('lon').result).not.toBe('ok');
  });
  it('6.F.6 flotte délogée = convoi rompu', () => {
    const { res } = run(['E A lon - bel', 'E F nth C A lon - bel', 'F F eng S F hol - nth', 'F F hol - nth']);
    expect(res('nth').dislodged).toBe(true);
    expect(res('lon').result).toBe('disrupted');
  });
  it('6.F.15 convoi par plusieurs routes', () => {
    const { res } = run(['E F eng C A lon - bel', 'E F nth C A lon - bel', 'E A lon - bel', 'F F bre S F mao - eng', 'F F mao - eng']);
    expect(res('lon').result).toBe('ok');
  });
  it('6.G.1 deux unités échangent par convoi', () => {
    const { res } = run(['E A nwy - swe', 'E F ska C A nwy - swe', 'R A swe - nwy']);
    expect(res('nwy').result).toBe('ok');
    expect(res('swe').result).toBe('ok');
  });
  it('6.F.14 paradoxe simple (Szykman)', () => {
    const { res } = run([
      'E F lon S F wal - eng', 'E F wal - eng',
      'F A bre - lon', 'F F eng C A bre - lon',
    ]);
    expect(res('wal').result).toBe('ok');
    expect(res('bre').result).not.toBe('ok');
  });
});

describe('retraites et partie complète', () => {
  it('retraites simultanées vers le même territoire', () => {
    const state: GameState = {
      ...initialState(),
      units: [],
      dislodged: [
        { unit: { type: 'A', power: 'AUS', loc: 'boh' }, attackerFrom: 'mun', attackerConvoyed: false },
        { unit: { type: 'A', power: 'RUS', loc: 'war' }, attackerFrom: 'pru', attackerConvoyed: false },
      ],
      phase: 'R',
    };
    const r = adjudicateRetreats(state, { AUS: [{ type: 'R', loc: 'boh', to: 'sil' }], RUS: [{ type: 'R', loc: 'war', to: 'sil' }] });
    expect(r.units.length).toBe(0);
  });
  it('dix ans de bots sans erreur', () => {
    let s = initialState();
    let seed = 1;
    const rand = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
    for (let i = 0; i < 40 && !s.winner; i++) {
      const orders: Partial<Record<Power, Order[]>> = {};
      for (const p of POWERS) orders[p] = botOrders(s, p, rand);
      s = processPhase(s, orders).next;
      expect(Object.keys(s.centers).length).toBeLessThanOrEqual(34);
      const provs = s.units.map((u) => u.loc.split('/')[0]);
      expect(new Set(provs).size).toBe(provs.length);
    }
    expect(s.year).toBeGreaterThan(1903);
  });
});
