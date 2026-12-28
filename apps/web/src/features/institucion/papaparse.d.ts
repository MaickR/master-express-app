declare module 'papaparse' {
  const Papa: { parse: (texto: string, opciones: { delimitersToGuess?: string[]; preview?: number }) => { data: string[][] } };
  export default Papa;
}
