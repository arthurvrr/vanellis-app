#!/usr/bin/env bash
# Teste da conferência de chaves SSH do setup-server.sh (G32): o login por senha só pode ser
# desligado se houver uma chave de verdade, que dê acesso ao terminal. Não precisa de Docker.
#
#   bash deploy/testar-chaves-ssh.sh
set -euo pipefail
cd "$(dirname "$0")"
# shellcheck source=chaves-ssh.sh
source ./chaves-ssh.sh

PASTA="$(mktemp -d)"
trap 'rm -rf "$PASTA"' EXIT
FALHAS=0
CHAVE='ssh-ed25519 AAAAC3NzaC1lZDI1NTE5AAAAIExemploDeChaveSoParaTeste usuario@pc'

arquivo() { printf '%s\n' "${@:2}" >"$PASTA/$1"; echo "$PASTA/$1"; }
espera() { # espera <sim|nao> <descrição> <arquivos...>
  local quer="$1" desc="$2"; shift 2
  local deu=nao
  if tem_chave_ssh "$@"; then deu=sim; fi
  if [ "$deu" = "$quer" ]; then echo "ok   $desc"; else echo "FALHA $desc (esperava $quer, deu $deu)"; FALHAS=$((FALHAS + 1)); fi
}

vazio="$(arquivo vazio)"
: >"$vazio"
so_comentario="$(arquivo comentario '# chave do suporte removida' '')"
boa="$(arquivo boa "$CHAVE")"
com_opcoes="$(arquivo opcoes "from=\"10.0.0.0/8\",no-agent-forwarding $CHAVE")"
so_deploy="$(arquivo deploy "command=\"/opt/vanellis-app/deploy/ssh-deploy.sh\",restrict $CHAVE")"
lixo="$(arquivo lixo 'isto nao e uma chave' 'ssh-ed25519' 'ssh-ed25519 nao-e-base64')"
rsa="$(arquivo rsa '# comentário' "ssh-rsa AAAAB3NzaC1yc2EAAAADAQABAAABgQExemplo usuario@pc")"
ecdsa="$(arquivo ecdsa "ecdsa-sha2-nistp256 AAAAE2VjZHNhLXNoYTItbmlzdHAyNTYExemplo x")"
sk="$(arquivo sk "sk-ssh-ed25519@openssh.com AAAAGnNrLXNzaC1lZDI1NTE5QG9wZW5zc2guY29tExemplo x")"

espera nao 'nenhum arquivo' "$PASTA/nao-existe"
espera nao 'arquivo vazio' "$vazio"
espera nao 'só comentários e linha em branco' "$so_comentario"
espera nao 'só a chave de deploy, presa a um comando (não dá terminal)' "$so_deploy"
espera nao 'linhas que não são chave' "$lixo"
espera nao 'vários arquivos, nenhum com chave de terminal' "$vazio" "$so_comentario" "$so_deploy" "$PASTA/nao-existe"
espera sim 'chave ed25519' "$boa"
espera sim 'chave com opções que não prendem a um comando' "$com_opcoes"
espera sim 'chave rsa depois de um comentário' "$rsa"
espera sim 'chave ecdsa' "$ecdsa"
espera sim 'chave de segurança física (sk-)' "$sk"
espera sim 'uma chave boa entre arquivos vazios e o de deploy' "$vazio" "$so_deploy" "$boa"

if [ "$FALHAS" -gt 0 ]; then echo "$FALHAS caso(s) falharam"; exit 1; fi
echo "Todos os casos passaram."
