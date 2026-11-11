#!/usr/bin/env sh
# Génère un fichier .env avec des secrets uniques (JWT, cookie, base de données) et un mot de passe administrateur aléatoire.
# À lancer une seule fois avant « docker compose up -d ». N'écrase jamais un .env existant.
set -eu

cd "$(dirname "$0")/.."

if [ -f .env ]; then
  echo "Le fichier .env existe déjà : rien n'a été modifié."
  exit 0
fi

if ! command -v openssl >/dev/null 2>&1; then
  echo "openssl est requis pour générer les secrets. Sinon, copiez .env.example en .env et remplacez chaque valeur « change_me »." >&2
  exit 1
fi

JWT_SECRET=$(openssl rand -hex 32)
COOKIE_SECRET=$(openssl rand -hex 32)
POSTGRES_PASSWORD=$(openssl rand -hex 16)
ADMIN_PASSWORD=$(openssl rand -base64 24 | tr -d '/+=\n' | cut -c1-20)

sed \
  -e "s|^JWT_SECRET=.*|JWT_SECRET=${JWT_SECRET}|" \
  -e "s|^COOKIE_SECRET=.*|COOKIE_SECRET=${COOKIE_SECRET}|" \
  -e "s|^POSTGRES_PASSWORD=.*|POSTGRES_PASSWORD=${POSTGRES_PASSWORD}|" \
  -e "s|^ADMIN_PASSWORD=.*|ADMIN_PASSWORD=${ADMIN_PASSWORD}|" \
  -e "s|^DATABASE_URL=.*|DATABASE_URL=postgresql://eventops:${POSTGRES_PASSWORD}@localhost:5432/eventops_db|" \
  .env.example > .env
chmod 600 .env

echo "Fichier .env créé avec des secrets uniques."
echo
echo "Connexion à la console :"
echo "  E-mail       : $(grep '^ADMIN_EMAIL=' .env | cut -d= -f2-)"
echo "  Mot de passe : ${ADMIN_PASSWORD}"
echo
echo "Notez ce mot de passe maintenant (il reste aussi dans .env), puis lancez : docker compose up --build -d"
