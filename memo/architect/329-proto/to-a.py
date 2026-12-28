import re
def sub(p, pairs, imp=None):
    s=open(p).read()
    for a,b in pairs:
        assert a in s, (p, a)
        s=s.replace(a,b,1)
    if imp: s=imp+s
    open(p,'w').write(s)
H='import { handler } from "@funstack/ui/action-error";\n'
sub('src/main.tsx',[('createRoot(','// #329 prototype: judge option (a).\n(globalThis as { __FSUI_329__?: string }).__FSUI_329__ = "a";\n\ncreateRoot(')])
sub('src/FolderTree.tsx',[('valueChangeAction={folderChangeAction}','valueChangeAction={handler(folderChangeAction)} /* (a): onValueChange */')],H)
sub('src/Views.tsx',[('''      valueChangeAction={(id) => {
        const next = views.find((v) => v.id === id);
        if (next) viewChangeAction(next);
      }}''','''      valueChangeAction={handler((id: string | null) => {
        const next = views.find((v) => v.id === id);
        if (next) viewChangeAction(next);
      })} /* (a): onValueChange */''')],H)
sub('src/AssetGrid.tsx',[
 ('valueChangeAction={selectedChangeAction}','valueChangeAction={handler(selectedChangeAction)} /* (a): onValueChange */'),
 ('sortChangeAction={sortChangeAction}','sortChangeAction={handler(sortChangeAction)} /* (a): onSortChange */'),
 ('<Menu.Item className="menu-item" action={() => mutations.edit(asset.id)}>','<Menu.Item className="menu-item" render={<button onClick={() => mutations.edit(asset.id)} />} /* (a): onClick */>'),
 ('<Button className="button" disabled={page <= 1} action={() => pageChangeAction(page - 1)}>','<Button className="button" disabled={page <= 1} render={<button onClick={() => pageChangeAction(page - 1)} />} /* (a): onClick */>'),
 ('<Button className="button" disabled={page >= pages} action={() => pageChangeAction(page + 1)}>','<Button className="button" disabled={page >= pages} render={<button onClick={() => pageChangeAction(page + 1)} />} /* (a): onClick */>'),
 ('<Button className="button" disabled={none} action={() => selectedChangeAction([])}>','<Button className="button" disabled={none} render={<button onClick={() => selectedChangeAction([])} />} /* (a): onClick */>'),
],H)
sub('src/TagFilters.tsx',[('<TagGroup.Root removeAction={removeAction}>','<TagGroup.Root removeAction={handler(removeAction)} /* (a): onRemove */>')],H)
sub('src/App.tsx',[('render={<Button action={refresh} />}','render={<Button render={<button onClick={refresh} />} />}')])
