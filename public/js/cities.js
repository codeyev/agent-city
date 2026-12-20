// City settings. x and z are the map's own units (1 = 10 m, x points east, z points south), r is half a building's width.
// places: well-known buildings a department can live in. Without top, the height comes from the building on the map.
// Mosques, churches and government residences stay in the city but are never used as department spots.

export const CITIES = {
  baku: {
    id: 'baku', lang: 'en', short: 'Baku', title: 'Baku Agent City', loading: 'Building Baku', aria: '3D model of Baku with agent departments in the Flame Towers',
    centerView: 'Departments', autoTitle: 'Baku time', tz: 'Asia/Baku', utc: 4, lat: 40.4, lon: 49.87, file: 'baku-agent-city',
    ground: '#b3a68c', park: '#5f8248', trees: 0, sunZ: [0.75, 0.12],
    map: [{ text: 'Caspian Sea', x: 430, z: 520, size: 62, gap: 16, sea: true }, { text: 'BAKU', x: -30, z: -400, size: 88, gap: 30 }], compass: [-520, 430],
    view: [[330, 300, 640], [-30, 0, 30]], near: [[124, 33, 20], 23], night: [0.55, 0.75, 0.5],
    reel: { dir: [0.97, 0.2], open: [[[470, 560, 1010], [-30, 0, 10]], [[330, 350, 800], [-70, 0, 40]], [[190, 96, 440], [-128, 8, 92]], [[70, 34, 268], [-166, 17, 112]]], end: [[300, 430, 860], [-78, 0, 40]] },
    demo: { exec: 'government', analytics: 'academy', finance: 'bank', legal: 'caspian', sales: 'denizmall', marketing: 'maiden', support: 'portbaku', events: 'crystal', it: 'tvtower', dev: 'crescent', quality: 'demirchi', training: 'heydar' },
    places: {
      heydar: { name: 'Heydar Aliyev Center', x: 165.4, z: -283.1, r: 13, top: 11.5 },
      crescent: { name: 'Crescent Hotel', x: 88.5, z: -14.3, r: 10, top: 25.5 },
      crystal: { name: 'Crystal Hall', x: 19.3, z: 290.9, r: 12, top: 5 },
      government: { name: 'Government House', x: 39.4, z: -36.6, r: 9, top: 9.8 },
      maiden: { name: 'Maiden Tower', x: -91.3, z: 48.2, r: 2.6, top: 6.2 },
      tvtower: { name: 'Baku TV Tower', x: -198.5, z: 285.3, r: 3.2, top: 46 },
      denizmall: { name: 'Deniz Mall', x: -90, z: 135, r: 9 },
      portbaku: { name: 'Port Baku Towers', x: 133, z: -66, r: 4.5 },
      bank: { name: 'Central Bank', x: -22, z: -90, r: 5 },
      caspian: { name: 'Caspian Plaza', x: -163, z: -165, r: 4 },
      demirchi: { name: 'Demirchi Tower', x: 199, z: -140, r: 4 },
      academy: { name: 'Academy of Sciences', x: -287, z: -30, r: 6 },
    },
  },
};
export const ORDER = ['baku'];
