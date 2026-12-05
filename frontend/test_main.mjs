import { rolldown } from 'rolldown';

async function testIndex() {
  try {
    const bundle = await rolldown({
      input: 'D:/JEWELOS/frontend/src/main.tsx',
      cwd: 'D:/JEWELOS/frontend',
      external: (id) => !id.startsWith('.') && !id.startsWith('D:') && !id.startsWith('@/'),
    });
    console.log('Rolldown bundled main.tsx successfully!');
  } catch (err) {
    console.log('Rolldown error on main.tsx:');
    console.log(err.message);
  }
}
testIndex();

