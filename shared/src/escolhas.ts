// Grupos de escolha nos detalhes do produto (RF100): a pista de cada grupo, sempre visível
// (RN95), e a frase do grupo que falta quando o cliente aperta Adicionar sem escolher (RN96).
interface GrupoDeEscolha {
  name: string;
  minSelect: number;
  maxSelect: number;
}

/** "Obrigatório · escolha 1", "Obrigatório · escolha de 2 a 3", "Opcional", "Opcional · até 2". */
export function pistaDoGrupo({ minSelect, maxSelect }: GrupoDeEscolha): string {
  if (minSelect === 0) return maxSelect > 1 ? `Opcional · até ${maxSelect}` : 'Opcional';
  return minSelect === maxSelect
    ? `Obrigatório · escolha ${minSelect}`
    : `Obrigatório · escolha de ${minSelect} a ${maxSelect}`;
}

/** "Escolha uma opção de tamanho para continuar"; com mínimo maior que 1, "Escolha 2 opções de…". */
export function fraseDaFalta({ name, minSelect }: GrupoDeEscolha): string {
  const quantas = minSelect > 1 ? `${minSelect} opções` : 'uma opção';
  return `Escolha ${quantas} de ${name.toLowerCase()} para continuar`;
}
