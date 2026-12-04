export function exportRekordboxXml(originalXml: string, sequenceIdsArray: number[][], playlistName: string): Blob {
  if (!originalXml) {
    throw new Error("Invalid original XML string.");
  }

  function escapeXml(unsafe: string): string {
    return unsafe.replace(/[<>&'"]/g, function (c) {
      switch (c) {
        case '<': return '&lt;';
        case '>': return '&gt;';
        case '&': return '&amp;';
        case '\'': return '&apos;';
        case '"': return '&quot;';
        default: return c;
      }
    });
  }

  // Generate prefix
  const finalName = playlistName === 'Sequence' 
    ? `KeyArc Sequence - ${new Date().toISOString().slice(0, 10)}` 
    : `KeyArc - ${playlistName}`;

  let newNodesStr = '';
  const indent = '        ';

  if (sequenceIdsArray.length === 1) {
    // Single sequence: Just a normal playlist
    const seq = sequenceIdsArray[0];
    newNodesStr = `\n${indent}<NODE Type="1" Name="${escapeXml(finalName)}" Count="${seq.length}" KeyType="0">`;
    for (const id of seq) {
      newNodesStr += `\n${indent}  <TRACK Key="${id}" />`;
    }
    newNodesStr += `\n${indent}</NODE>`;
  } else {
    // Multiple sequences: Create a folder node holding the multiple playlists
    newNodesStr = `\n${indent}<NODE Type="0" Name="${escapeXml(finalName)}" Count="${sequenceIdsArray.length}">`;
    for (let i = 0; i < sequenceIdsArray.length; i++) {
      const seq = sequenceIdsArray[i];
      newNodesStr += `\n${indent}  <NODE Type="1" Name="Setlist ${i + 1}" Count="${seq.length}" KeyType="0">`;
      for (const id of seq) {
        newNodesStr += `\n${indent}    <TRACK Key="${id}" />`;
      }
      newNodesStr += `\n${indent}  </NODE>`;
    }
    newNodesStr += `\n${indent}</NODE>`;
  }

  // Goal: Inject newNodesStr into the original XML string safely.
  // We want to insert it right before the closing tag of the ROOT node.
  // Structure:
  // <PLAYLISTS>
  //   <NODE Type="0" Name="ROOT" Count="...">
  //     ...
  //   </NODE>
  // </PLAYLISTS>
  // </DJ_PLAYLISTS>

  // First, find the <PLAYLISTS> block
  const playlistsMatch = originalXml.match(/<PLAYLISTS[\s\S]*?<\/PLAYLISTS>/i);
  if (!playlistsMatch) {
    // If <PLAYLISTS> doesn't exist, we just append it before </DJ_PLAYLISTS>
    const djPlaylistsMatch = originalXml.match(/<\/DJ_PLAYLISTS>/i);
    if (!djPlaylistsMatch) {
      throw new Error("Invalid Rekordbox XML: Missing </DJ_PLAYLISTS>");
    }
    const idx = djPlaylistsMatch.index!;
    const newPlaylistsBlock = `
  <PLAYLISTS>
    <NODE Type="0" Name="ROOT" Count="1">${newNodesStr}
    </NODE>
  </PLAYLISTS>
`;
    const finalXml = originalXml.substring(0, idx) + newPlaylistsBlock + originalXml.substring(idx);
    return new Blob([finalXml], { type: 'application/xml' });
  }

  const playlistsStr = playlistsMatch[0];
  const playlistsStartIdx = playlistsMatch.index!;
  const playlistsEndIdx = playlistsStartIdx + playlistsStr.length;

  // Let's find the closing tag of the ROOT node. 
  // It's the last </NODE> before </PLAYLISTS> inside the playlistsStr.
  const lastNodeCloseMatch = [...playlistsStr.matchAll(/<\/NODE>/gi)].pop();

  if (lastNodeCloseMatch) {
    // We found the last </NODE>, which should close the ROOT node.
    // Insert newNodesStr right before it.
    const insertIdxInPlaylists = lastNodeCloseMatch.index!;
    const newPlaylistsStr = 
      playlistsStr.substring(0, insertIdxInPlaylists) + 
      newNodesStr + '\n    ' + 
      playlistsStr.substring(insertIdxInPlaylists);

    const finalXml = originalXml.substring(0, playlistsStartIdx) + newPlaylistsStr + originalXml.substring(playlistsEndIdx);
    
    return new Blob([finalXml], { type: 'application/xml' });
  } else {
    // If there is no </NODE> in <PLAYLISTS>...</PLAYLISTS>, it might be empty or self-closing like:
    // <PLAYLISTS>
    //   <NODE Type="0" Name="ROOT" Count="0"/>
    // </PLAYLISTS>
    // We replace the self-closing ROOT node with an open-close one containing our new node.
    const selfClosingRootMatch = playlistsStr.match(/<NODE[^>]*Name="ROOT"[^>]*\/>/i);
    
    if (selfClosingRootMatch) {
      const rootStr = selfClosingRootMatch[0];
      // Convert <NODE ... /> to <NODE ... > ... </NODE>
      const openRootStr = rootStr.replace(/\/>$/, '>');
      const newRootStr = openRootStr + newNodesStr + '\n    </NODE>';
      
      const newPlaylistsStr = playlistsStr.replace(rootStr, newRootStr);
      const finalXml = originalXml.substring(0, playlistsStartIdx) + newPlaylistsStr + originalXml.substring(playlistsEndIdx);
      return new Blob([finalXml], { type: 'application/xml' });
    } else {
      // Very weird structure, maybe <PLAYLISTS></PLAYLISTS> with no ROOT node.
      // We will inject a ROOT node inside <PLAYLISTS>
      const insertIdx = playlistsStr.lastIndexOf('</PLAYLISTS>');
      const newRootBlock = `\n    <NODE Type="0" Name="ROOT" Count="1">${newNodesStr}\n    </NODE>\n  `;
      const newPlaylistsStr = playlistsStr.substring(0, insertIdx) + newRootBlock + playlistsStr.substring(insertIdx);
      const finalXml = originalXml.substring(0, playlistsStartIdx) + newPlaylistsStr + originalXml.substring(playlistsEndIdx);
      
      return new Blob([finalXml], { type: 'application/xml' });
    }
  }
}
