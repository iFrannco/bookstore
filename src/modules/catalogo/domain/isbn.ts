function digito13(base: string): number {
  const suma = [...base].reduce((total, valor, i) => total + Number(valor) * (i % 2 ? 3 : 1), 0);
  return (10 - suma % 10) % 10;
}

export function normalizarISBN(texto: string): string {
  const isbn = texto.replace(/[\s-]/g, '').toUpperCase();
  if (/^\d{9}[\dX]$/.test(isbn)) {
    const suma = [...isbn].reduce((total, valor, i) =>
      total + (valor === 'X' ? 10 : Number(valor)) * (10 - i), 0);
    if (suma % 11 === 0) {
      const base = '978' + isbn.slice(0, 9);
      return base + digito13(base);
    }
  }
  if (/^97[89]\d{10}$/.test(isbn) && digito13(isbn.slice(0, 12)) === Number(isbn[12])) {
    return isbn;
  }
  throw new Error('ISBN inválido');
}
