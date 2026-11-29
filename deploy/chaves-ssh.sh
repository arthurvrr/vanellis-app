# Conferência de chaves SSH usada pelo setup-server.sh antes de desligar o login por senha (G32).
# Testada por deploy/testar-chaves-ssh.sh.

# tem_chave_ssh <authorized_keys...>: verdadeiro se algum dos arquivos tem uma chave pública que dá
# acesso ao terminal. Não contam: arquivo que não existe ou está vazio, comentários, linhas que não
# são chave, e chave presa a um comando (command="..."), como a chave de deploy, que só publica.
tem_chave_ssh() {
  local f
  for f in "$@"; do
    [ -s "$f" ] || continue
    if grep -v -E '^[[:space:]]*(#|$)' "$f" | grep -v 'command=' |
      grep -q -E '(^|[[:space:],])(ssh-(ed25519|rsa|dss)|ecdsa-sha2-nistp[0-9]+|sk-(ssh-ed25519|ecdsa-sha2-nistp256)@openssh\.com)[[:space:]]+AAAA[A-Za-z0-9+/=]+'; then
      return 0
    fi
  done
  return 1
}
