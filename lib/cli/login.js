import { exec } from 'node:child_process';
import { addAccount, defaultDomainForRealm, fetchAccount, listAccounts, pollLoginToken, resolveRealm, startLogin } from '../host/auth.js';
const args = process.argv.slice(2);
const isGlobal = args.includes('--global') || args.includes('global');
const realm = isGlobal ? 'global' : 'cn';
const wanted = args.filter((a) => a !== '--global' && a !== 'global').join(' ').trim();
async function main() {
    const site = await startLogin(realm);
    const label = realm === 'global' ? 'WorkBuddy 国际版' : 'WorkBuddy 国内版';
    console.log(`\n请用浏览器登录 ${label}（要新增的账号）：\n\n  ${site.authUrl}\n`);
    try {
        exec(`open "${site.authUrl}"`);
    }
    catch { }
    const tok = await pollLoginToken(site.state, 180000, realm);
    const domain = tok.domain || defaultDomainForRealm(realm);
    let acct = {};
    try {
        acct = await fetchAccount(site.state, tok.accessToken, domain, realm);
    }
    catch { }
    const now = Date.now();
    const acc = addAccount({
        id: acct.uid || tok.uid || undefined,
        name: wanted || acct.nickname || acct.nickName || acct.name || (realm === 'global' ? 'WorkBuddy AI' : 'WorkBuddy'),
        access: tok.accessToken,
        refresh: tok.refreshToken || '',
        expires: tok.expiresIn > 0 ? now + tok.expiresIn * 1000 : (tok.expiresAt || 0),
        refreshExpiresAt: tok.refreshExpiresIn > 0 ? now + tok.refreshExpiresIn * 1000 : (tok.refreshExpiresAt || 0),
        domain,
        realm: resolveRealm(realm, domain),
        uid: acct.uid || tok.uid || '',
        tokenType: tok.tokenType || '',
    });
    const st = listAccounts();
    console.log(`已加入账号池：[${acc.realm === 'global' ? 'Global' : 'CN'}] ${acc.name}（共 ${st.accounts.length} 个账号，模式 ${st.mode}）`);
}
main().catch((error) => {
    console.error(`登录失败：${error instanceof Error ? error.message : String(error)}`);
    process.exit(1);
});
