# Contribuer à EventOps

Merci de l'intérêt porté au projet. Les issues et les pull requests sont les bienvenues.

## Mise en place

```bash
git clone https://github.com/fachabid/Events_ops.git
cd Events_ops
npm install
cp .env.example .env
npm run docker:up      # PostgreSQL seul, sur 127.0.0.1
npm run dev            # moteur, migrations, premier administrateur
```

## Avant d'ouvrir une pull request

```bash
npm test                                # tests du moteur (base eventops_test créée automatiquement)
npx tsc --noEmit -p server              # vérification des types
npm --workspace=dashboard run build     # compilation de la console
```

- Les tests n'utilisent jamais votre base de développement : ils ont leur propre base (`eventops_test`).
- Ajoutez un test pour tout changement de comportement du moteur.
- Gardez les messages d'interface en français naturel et direct.
- Pour l'interface, respectez [`dashboard/DESIGN.md`](dashboard/DESIGN.md) : mode sombre uniquement, pas d'ombres ni de dégradés, états en point et libellé, texte de 12 px au minimum, aucune ressource externe à l'exécution.
- Une pull request = un sujet. Décrivez le problème résolu et comment vous l'avez vérifié.

## Signaler un bug

Indiquez la version, ce que vous attendiez, ce qui s'est passé et les étapes pour reproduire. Pour une faille de sécurité, voir [`SECURITY.md`](SECURITY.md).
