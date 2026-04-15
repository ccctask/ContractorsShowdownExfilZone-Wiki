export async function getServerSideProps() {
  return {
    redirect: {
      destination: '/zh',
      permanent: false,
    },
  };
}

export default function RootRedirect() {
  return null;
}
