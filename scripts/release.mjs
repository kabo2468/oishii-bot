import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';

const target = process.argv[2];
if (process.argv.length !== 3 || !/^(major|minor|patch|\d+\.\d+\.\d+)$/.test(target ?? '')) {
  console.error('Usage: pnpm release <major|minor|patch|x.y.z>');
  process.exit(1);
}

function git(...args) {
  return execFileSync('git', args, { encoding: 'utf8' }).trim();
}

function run(command, ...args) {
  console.log(`\n> ${command} ${args.join(' ')}`);
  execFileSync(command, args, { stdio: 'inherit' });
}

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

function isAncestor(ancestor, descendant) {
  try {
    git('merge-base', '--is-ancestor', ancestor, descendant);
    return true;
  } catch {
    return false;
  }
}

let releaseStarted = false;
try {
  process.chdir(git('rev-parse', '--show-toplevel'));
  assert(git('branch', '--show-current') === 'develop', 'develop ブランチで実行してください。');
  assert(!git('status', '--porcelain'), '変更をコミットして、作業ツリーをクリーンにしてください。');
  for (const state of ['MERGE_HEAD', 'CHERRY_PICK_HEAD', 'REVERT_HEAD']) {
    assert(!existsSync(git('rev-parse', '--git-path', state)), '進行中の Git 操作を完了してください。');
  }

  run('git', 'fetch', 'origin', '--tags');
  assert(isAncestor('develop', 'origin/develop') || isAncestor('origin/develop', 'develop'),
    'develop と origin/develop が分岐しています。先に解消してください。');
  assert(isAncestor('master', 'origin/master') || isAncestor('origin/master', 'master'),
    'master と origin/master が分岐しています。先に解消してください。');
  run('git', 'merge', '--ff-only', 'origin/develop');
  assert(isAncestor('master', 'develop') && isAncestor('origin/master', 'develop'),
    'master の変更を先に develop に取り込んでください。');

  const current = JSON.parse(readFileSync('package.json', 'utf8')).version;
  assert(/^\d+\.\d+\.\d+$/.test(current), '現在のバージョンは安定版 x.y.z である必要があります。');
  const parts = current.split('.').map(Number);
  let next = target;
  if (target === 'major') next = `${parts[0] + 1}.0.0`;
  if (target === 'minor') next = `${parts[0]}.${parts[1] + 1}.0`;
  if (target === 'patch') next = `${parts[0]}.${parts[1]}.${parts[2] + 1}`;
  assert(/^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/.test(next), '有効なバージョンを指定してください。');
  const nextParts = next.split('.').map(Number);
  const difference = nextParts.map((part, i) => part - parts[i]).find(value => value !== 0);
  assert(difference > 0, `${current} より新しいバージョンを指定してください。`);
  const tag = `v${next}`;
  assert(!git('tag', '--list', tag), `${tag} は既に存在します。`);

  console.log(`\nRelease: ${current} -> ${next}`);
  run('pnpm', 'install', '--frozen-lockfile');
  run('pnpm', 'test');
  assert(!git('status', '--porcelain'), '検証後に未コミットの変更があります。確認してください。');

  releaseStarted = true;
  run('git', 'switch', 'master');
  run('git', 'merge', '--ff-only', 'origin/master');
  run('git', 'merge', '--no-ff', 'develop', '-m', `Merge develop for ${tag}`);
  run('pnpm', 'version', next);
  assert(JSON.parse(readFileSync('package.json', 'utf8')).version === next,
    'package.json のバージョンが一致しません。');
  assert(git('rev-parse', `${tag}^{commit}`) === git('rev-parse', 'HEAD'),
    'リリースタグが HEAD と一致しません。');
  assert(!git('status', '--porcelain'), 'バージョン更新後に未コミットの変更があります。');
  run('git', 'switch', 'develop');
  run('git', 'merge', '--ff-only', 'master');
  run('git', 'push', '--atomic', 'origin', 'master', 'develop', `refs/tags/${tag}`);
  console.log(`\n${tag} を公開しました。GitHub Actions で Docker イメージの公開・署名・検証が実行されます。`);
} catch (error) {
  console.error(`\nリリースを停止しました: ${error.message}`);
  if (releaseStarted) {
    console.error('ローカルのブランチ・コミット・タグは保持しています。git status と git log を確認してください。');
    console.error('push のみ失敗した場合は、原因を解消して表示済みの git push --atomic コマンドを再実行してください。');
  }
  process.exitCode = 1;
}
