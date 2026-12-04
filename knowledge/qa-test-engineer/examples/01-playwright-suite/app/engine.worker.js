importScripts('./protocol.classic.js');
onmessage = ({ data }) => setTimeout(() => postMessage({ v: self.PROTOCOL.V, type: 'result', id: data.id,
  colors: [{ rgb: [231, 111, 81], hex: '#E76F51', share: 0.6 }, { rgb: [38, 70, 83], hex: '#264653', share: 0.4 }] }), 300);
